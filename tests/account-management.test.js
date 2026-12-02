const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

let account;
let openBooking;
let resetCalls = 0;
let lastWhere;
const transaction = { LOCK: { UPDATE: 'UPDATE' } };
const models = {
  sequelize: { transaction: async (_options, work) => work(transaction) },
  User: {
    findByPk: async () => account,
    findAll: async ({ where }) => { lastWhere = where; return []; },
  },
  Reservation: { OPEN_STATUSES: ['Pending', 'Reserved', 'Active'], findOne: async () => openBooking },
};
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (parent?.filename.endsWith('/controllers/it/user.js')) {
    if (request === '../../models') return models;
    if (request === '../../services/passwordReset') return { sendPasswordReset: async () => { resetCalls++; } };
  }
  return originalLoad.apply(this, arguments);
};
const controller = require('../controllers/it/user');
Module._load = originalLoad;

function setup(actor = { id: 1, role: 'Admin' }, role = 'Staff') {
  resetCalls = 0;
  openBooking = null;
  account = { id: 2, role, email: 'person@communityfoodbank.org', firstName: 'Person', lastName: 'Name', isActive: true, isApproved: true,
    setPassword: async function (password) { this.passwordHash = password; },
    save: async function () { this.saved = true; },
  };
  const flashes = [];
  const req = { params: { id: '2' }, query: {}, flash: (type, message) => flashes.push({ type, message }) };
  const res = { locals: { currentUser: actor, effectiveRole: actor.role }, status(code) { this.statusCode = code; return this; }, render(view, data) { this.view = view; this.data = data; }, redirect(path) { this.location = path; } };
  return { req, res, flashes };
}

test('admins see only undeleted staff accounts', async () => {
  const { req, res } = setup();
  await controller.index(req, res);
  assert.equal(lastWhere.role, 'Staff');
  assert.equal(lastWhere.deletedAt, null);
});

test('admins may send staff reset links, but cannot manage privileged accounts or themselves', async () => {
  let ctx = setup();
  await controller.resetPassword(ctx.req, ctx.res);
  assert.equal(resetCalls, 1);
  assert.match(ctx.flashes[0].message, /reset link was sent/);
  ctx = setup(undefined, 'IT Admin');
  await controller.resetPassword(ctx.req, ctx.res);
  assert.equal(ctx.res.statusCode, 403);
  assert.equal(resetCalls, 0);
  ctx = setup({ id: 2, role: 'IT Admin' }, 'IT Admin');
  await controller.resetPassword(ctx.req, ctx.res);
  assert.equal(ctx.res.statusCode, 403);
});

test('deletion rejects open bookings and privileged targets for admins', async () => {
  let ctx = setup();
  openBooking = { id: 4 };
  await controller.deleteAccount(ctx.req, ctx.res);
  assert.equal(account.saved, undefined);
  assert.match(ctx.flashes[0].message, /bookings/);
  ctx = setup(undefined, 'Admin');
  await controller.deleteAccount(ctx.req, ctx.res);
  assert.equal(ctx.res.statusCode, 403);
  assert.equal(account.saved, undefined);
});

test('IT admin deletion anonymizes credentials and retains the account record', async () => {
  const ctx = setup({ id: 1, role: 'IT Admin' }, 'Admin');
  await controller.deleteAccount(ctx.req, ctx.res);
  assert.equal(account.saved, true);
  assert.equal(account.firstName, 'Deleted');
  assert.equal(account.lastName, 'User');
  assert.match(account.email, /^deleted-[a-f0-9]+@invalid\.example$/);
  assert.equal(account.isActive, false);
  assert.equal(account.isApproved, false);
  assert.equal(account.emailVerified, false);
  assert.equal(account.passwordResetTokenHash, null);
  assert.equal(account.emailVerificationTokenHash, null);
  assert(account.deletedAt instanceof Date);
  assert.equal(ctx.res.location, '/it/users');
});
