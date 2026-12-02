// Run only against a disposable, migrated SQL Server database:
// RUN_LOCKOUT_SQL_TESTS=1 DB_HOST=... DB_NAME=... node --test tests/login-lockout.integration.test.js
const test = require('node:test');
const assert = require('node:assert/strict');

if (process.env.RUN_LOCKOUT_SQL_TESTS !== '1') {
  test('SQL Server login lockout integration', { skip: 'Set RUN_LOCKOUT_SQL_TESTS=1 with a disposable migrated database' }, () => {});
} else {
  const { sequelize, User, ActivityLog } = require('../models');
  const { issueToken } = require('../utils/authTokens');
  const { resetPasswordSubmit } = require('../controllers/user');
  const { unlockAccount } = require('../controllers/it/user');
  const suffix = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const users = [];
  let driver, admin, it;
  const password = 'CorrectPass1!';
  const response = (actor) => ({ locals: { currentUser: actor }, status(code) { this.statusCode = code; return this; }, render(_view, data) { this.error = data; }, redirect(url) { this.location = url; } });
  const request = (id) => ({ params: { id: String(id) }, ip: '127.0.0.1', flash(type, message) { this.notice = { type, message }; } });

  test.before(async () => {
    for (const role of ['Staff', 'Admin', 'IT Admin']) {
      const user = await User.register({ firstName: 'Test', lastName: role, email: `${role.replace(/\W/g, '')}-${suffix}@example.org`, role, isActive: true, isApproved: true }, password);
      users.push(user);
    }
    [driver, admin, it] = users;
  });
  test.after(async () => {
    if (users.length) {
      const ids = users.map((u) => u.id);
      await ActivityLog.destroy({ where: { userId: ids } });
      await User.destroy({ where: { id: ids } });
    }
    await sequelize.close();
  });

  test('concurrent failures lock exactly at the threshold and block correct credentials', async () => {
    const results = await Promise.all(Array.from({ length: 5 }, () => User.authenticate(driver.email, 'wrong', { ip: '127.0.0.1' })));
    assert(results.every((result) => result === null));
    await driver.reload();
    assert.equal(driver.failedLoginCount, 5);
    assert(driver.lockedUntil > new Date());
    assert.equal(await User.authenticate(driver.email, password), null);
    assert.equal(await ActivityLog.count({ where: { userId: driver.id, action: 'LoginLocked' } }), 1);
  });

  test('admin unlock clears state and records the actor, with role restrictions', async () => {
    let req = request(admin.id); let res = response(admin);
    await unlockAccount(req, res);
    assert.equal(res.statusCode, 403);
    req = request(it.id); res = response(admin);
    await unlockAccount(req, res);
    assert.equal(res.statusCode, 403);
    req = request(driver.id); res = response(admin);
    await unlockAccount(req, res);
    assert.equal(req.notice.type, 'success');
    await driver.reload();
    assert.equal(driver.failedLoginCount, 0);
    assert.equal(driver.lockedUntil, null);
    assert.equal(await ActivityLog.count({ where: { userId: admin.id, action: 'LoginUnlocked' } }), 1);
  });

  test('success clears failures and expired lockouts restart the window', async () => {
    await User.authenticate(driver.email, 'wrong');
    assert(await User.authenticate(driver.email, password));
    await driver.reload();
    assert.equal(driver.failedLoginCount, 0);
    await driver.update({ failedLoginCount: 5, failedLoginWindowAt: new Date(Date.now() - 31 * 60000), lockedUntil: new Date(Date.now() - 1000) });
    await User.authenticate(driver.email, 'wrong');
    await driver.reload();
    assert.equal(driver.failedLoginCount, 1);
    assert.equal(driver.lockedUntil, null);
    await driver.update({ failedLoginCount: 4, failedLoginWindowAt: new Date(Date.now() - 16 * 60000) });
    await User.authenticate(driver.email, 'wrong');
    await driver.reload();
    assert.equal(driver.failedLoginCount, 1);
    assert.equal(driver.lockedUntil, null);
    await driver.update({ failedLoginCount: 5, lockedUntil: new Date(Date.now() - 1000) });
    assert(await User.authenticate(driver.email, password));
    await driver.reload();
    assert.equal(driver.failedLoginCount, 0);
  });

  test('IT admin can unlock an admin without changing active status', async () => {
    await admin.update({ failedLoginCount: 5, failedLoginWindowAt: new Date(), lockedUntil: new Date(Date.now() + 60000), isActive: false });
    const req = request(admin.id); const res = response(it);
    await unlockAccount(req, res);
    assert.equal(req.notice.type, 'success');
    await admin.reload();
    assert.equal(admin.lockedUntil, null);
    assert.equal(admin.isActive, false);
  });

  test('successful password reset clears lockout and invalidates the reset token', async () => {
    const { token, tokenHash, expiresAt } = issueToken(3600000);
    await driver.update({ failedLoginCount: 5, failedLoginWindowAt: new Date(), lockedUntil: new Date(Date.now() + 60000), passwordResetTokenHash: tokenHash, passwordResetExpiresAt: expiresAt });
    const req = { params: { token }, body: { password: 'NewPassword1!' }, flash(type, message) { this.notice = { type, message }; } };
    const res = response(admin);
    await resetPasswordSubmit(req, res);
    assert.equal(res.location, '/login');
    await driver.reload();
    assert.equal(driver.failedLoginCount, 0);
    assert.equal(driver.lockedUntil, null);
    assert(await User.authenticate(driver.email, 'NewPassword1!'));
    const again = response(admin);
    await resetPasswordSubmit(req, again);
    assert.equal(again.location, '/forgot-password');
  });
}
