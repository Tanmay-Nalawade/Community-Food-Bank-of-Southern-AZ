const crypto = require("crypto");
const { Op, Transaction } = require("sequelize");
const { sequelize, User, Reservation, ActivityLog } = require("../../models");
const { sendPasswordReset } = require("../../services/passwordReset");
const { lockUserById } = require("../../services/userLock");
const { renderError } = require("../../utils/httpError");
const { fetchPage, PAGE_SIZE } = require("../../utils/pagination");
const { queryString, containsAny } = require("../../utils/query");

const BY_NAME = [["firstName", "ASC"], ["lastName", "ASC"]];

function buildUserFilter(query, roleForView) {
  const q = queryString(query.q);
  const role = queryString(query.role);
  const where = { deletedAt: null };

  if (roleForView !== "IT Admin") {
    where.role = "Staff";
  } else if (role) {
    where.role = role;
  }

  if (q) {
    Object.assign(where, containsAny(["firstName", "lastName", "email"], q));
  }

  return where;
}

function filterQueryString(query) {
  const params = new URLSearchParams();
  const q = queryString(query.q);
  const role = queryString(query.role);
  if (q) params.set("q", q);
  if (role) params.set("role", role);
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

exports.index = async (req, res) => {
  const where = buildUserFilter(req.query, res.locals.effectiveRole);

  const { items: users, hasMore, nextSkip } = await fetchPage(
    (skip, limit) => User.findAll({ where, order: BY_NAME, offset: skip, limit }),
    0,
  );

  res.render("it/users/index", {
    title: "Manage Users",
    users,
    q: queryString(req.query.q),
    role: queryString(req.query.role),
    hasMore,
    nextSkip,
    pageSize: PAGE_SIZE,
    moreUrl: `/it/users/more${filterQueryString(req.query)}`,
    activeNav: "it-users",
    canEditRoles: res.locals.effectiveRole === "IT Admin",
  });
};

exports.more = async (req, res) => {
  const where = buildUserFilter(req.query, res.locals.effectiveRole);
  const skip = Math.max(0, Number(req.query.skip) || 0);

  const { items: users, hasMore } = await fetchPage(
    (s, limit) => User.findAll({ where, order: BY_NAME, offset: s, limit }),
    skip,
  );

  res.set("X-Has-More", hasMore ? "1" : "0");
  res.render("it/users/_rows", { users });
};

exports.edit = async (req, res) => {
  const user = await User.findByPk(req.params.id);

  if (!user || user.deletedAt || (res.locals.effectiveRole !== "IT Admin" && user.role !== "Staff")) {
    return renderError(res, 404, "User not found.");
  }

  res.render("it/users/edit", {
    title: `${user.firstName} ${user.lastName}`,
    editUser: user,
    isSelf: user.id === res.locals.currentUser.id,
    canEditRoles: res.locals.effectiveRole === "IT Admin",
    activeNav: "it-users",
  });
};

exports.update = async (req, res) => {
  const user = await User.findByPk(req.params.id);

  if (!user || user.deletedAt) {
    return renderError(res, 404, "User not found.");
  }

  if (user.id === res.locals.currentUser.id) {
    req.flash("error", "You can't change your own role or active status. Ask another IT Admin.");
    return res.redirect(`/it/users/${user.id}/edit`);
  }

  user.role = req.body.role;
  user.isActive = req.body.isActive === "on";
  user.emailVerified = req.body.emailVerified === "on";
  await user.save();

  req.flash("success", "User updated.");
  res.redirect("/it/users");
};

function canManageAccount(actor, user) {
  return actor.id !== user.id && (actor.role === "IT Admin" || user.role === "Staff");
}

exports.unlockAccount = async (req, res) => {
  const result = await sequelize.transaction(async (transaction) => {
    await lockUserById(req.params.id, transaction);
    const user = await User.findByPk(req.params.id, { transaction });
    if (!user || user.deletedAt) return "missing";
    if (!canManageAccount(res.locals.currentUser, user)) return "forbidden";
    if (!user.lockedUntil || user.lockedUntil <= new Date()) return "not_locked";
    user.failedLoginCount = 0;
    user.failedLoginWindowAt = null;
    user.lockedUntil = null;
    await user.save({ fields: ["failedLoginCount", "failedLoginWindowAt", "lockedUntil"], transaction });
    await ActivityLog.create({
      userId: res.locals.currentUser.id,
      action: "LoginUnlocked",
      detail: `Unlocked login for user #${user.id}`,
      ip: req.ip,
    }, { transaction });
    return "unlocked";
  });
  if (result === "missing") return renderError(res, 404, "User not found.");
  if (result === "forbidden") return renderError(res, 403, "You cannot manage this account.");
  req.flash(result === "unlocked" ? "success" : "error",
    result === "unlocked" ? "Login unlocked." : "This account is not currently locked.");
  return res.redirect(`/it/users/${req.params.id}/edit`);
};

exports.resetPassword = async (req, res) => {
  const user = await User.findByPk(req.params.id);
  if (!user || user.deletedAt) return renderError(res, 404, "User not found.");
  if (!canManageAccount(res.locals.currentUser, user)) {
    return renderError(res, 403, "You cannot manage this account.");
  }
  try {
    await sendPasswordReset(user);
    req.flash("success", `A password reset link was sent to ${user.email}.`);
  } catch (error) {
    console.error("Failed to send password reset email:", error);
    req.flash("error", "Could not send the password reset email. Check the email settings and try again.");
  }
  return res.redirect(`/it/users/${user.id}/edit`);
};

exports.deleteAccount = async (req, res) => {
  const result = await sequelize.transaction(
    { isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE },
    async (transaction) => {
      const user = await User.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!user || user.deletedAt) return "missing";
      if (!canManageAccount(res.locals.currentUser, user)) return "forbidden";
      const open = await Reservation.findOne({
        where: { userId: user.id, status: { [Op.in]: Reservation.OPEN_STATUSES } },
        transaction,
      });
      if (open) return "open";

      user.firstName = "Deleted";
      user.lastName = "User";
      user.email = `deleted-${crypto.randomBytes(24).toString("hex")}@invalid.example`;
      user.isActive = false;
      user.isApproved = false;
      user.emailVerified = false;
      user.emailVerificationTokenHash = null;
      user.emailVerificationExpiresAt = null;
      user.passwordResetTokenHash = null;
      user.passwordResetExpiresAt = null;
      user.deletedAt = new Date();
      await user.setPassword(crypto.randomBytes(32).toString("hex"));
      await user.save({ transaction });
      return "deleted";
    },
  );
  if (result === "missing") return renderError(res, 404, "User not found.");
  if (result === "forbidden") return renderError(res, 403, "You cannot manage this account.");
  if (result === "open") {
    req.flash("error", "Resolve this account's pending, reserved, or active bookings before deleting it.");
    return res.redirect(`/it/users/${req.params.id}/edit`);
  }
  req.flash("success", "Account deleted. Trip and activity history has been retained.");
  return res.redirect("/it/users");
};
