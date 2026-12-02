const crypto = require("crypto");
const { promisify } = require("util");
const { DataTypes, Model, UniqueConstraintError } = require("sequelize");
const { sequelize } = require("../config/db");
const { lockUserByEmail } = require("../services/userLock");

const pbkdf2 = promisify(crypto.pbkdf2);

// Replaces passport-local-mongoose's hashing. Stored as one self-describing
// string ("pbkdf2_sha256$<iterations>$<salt>$<hash>") so the work factor can
// be raised later without a schema change — existing hashes keep verifying
// with the iteration count and key length they were created with (the key
// length is implied by the hash's length). Accounts imported from the old
// MongoDB app carry passport-local-mongoose's parameters (25,000
// iterations, 512-byte key) in this same format, and are upgraded to the
// current parameters the next time that person logs in.
const HASH_ALGORITHM = "pbkdf2_sha256";
const HASH_ITERATIONS = 600000; // OWASP 2023 recommendation for PBKDF2-SHA256
const HASH_KEYLEN = 32;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_FAILURE_LIMIT = 5;

// Same messages the old passport-local-mongoose errorMessages option used.
const AUTH_ERRORS = {
  incorrect: "Incorrect email or password.",
  userExists: "An account with that email already exists.",
};

async function hashPassword(
  password,
  { iterations = HASH_ITERATIONS, keylen = HASH_KEYLEN, salt = crypto.randomBytes(16).toString("hex") } = {},
) {
  const derived = await pbkdf2(String(password), salt, iterations, keylen, "sha256");
  return [HASH_ALGORITHM, iterations, salt, derived.toString("hex")].join("$");
}

function parseHash(stored) {
  const [algorithm, iterations, salt, hash] = String(stored || "").split("$");
  if (algorithm !== HASH_ALGORITHM || !salt || !hash || !/^[0-9a-f]+$/i.test(hash) || !(Number(iterations) > 0)) {
    return null;
  }
  return { iterations: Number(iterations), salt, hash, keylen: hash.length / 2 };
}

async function verifyPassword(password, stored) {
  const parsed = parseHash(stored);
  if (!parsed) {
    return false;
  }
  const candidate = (await hashPassword(password, parsed)).split("$")[3];
  const a = Buffer.from(candidate, "hex");
  const b = Buffer.from(parsed.hash, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// True for hashes made with weaker-than-current parameters (e.g. imported
// from the MongoDB app), which get re-hashed on the next successful login.
function needsRehash(stored) {
  const parsed = parseHash(stored);
  return Boolean(parsed) && (parsed.iterations < HASH_ITERATIONS || parsed.keylen !== HASH_KEYLEN);
}

class User extends Model {
  // Creates the account with a hashed password. Throws an Error whose
  // message is user-presentable when the email is already registered.
  static async register(fields, password) {
    const user = this.build(fields);
    await user.setPassword(password);
    try {
      await user.save();
    } catch (error) {
      if (error instanceof UniqueConstraintError) {
        throw new Error(AUTH_ERRORS.userExists);
      }
      throw error;
    }
    return user;
  }

  // Looks up by email with the password hash included and verifies it.
  // Resolves to the user, or null for an unknown email / wrong password —
  // deliberately indistinguishable to the caller.
  static async authenticate(email, password, { ip } = {}) {
    const normalizedEmail = String(email || "").trim().toLowerCase();
    return sequelize.transaction(async (transaction) => {
      const id = await lockUserByEmail(normalizedEmail, transaction);
      if (!id) return null;
      const user = await this.scope("withSecrets").findByPk(id, { transaction });
      if (!user || user.deletedAt || !user.isActive) return null;

      const now = new Date();
      if (user.lockedUntil && user.lockedUntil > now) return null;
      const valid = await verifyPassword(password, user.passwordHash);
      if (!valid) {
        if (!user.failedLoginWindowAt || now - user.failedLoginWindowAt >= LOGIN_WINDOW_MS || user.lockedUntil) {
          user.failedLoginCount = 0;
          user.failedLoginWindowAt = now;
          user.lockedUntil = null;
        }
        user.failedLoginCount += 1;
        if (user.failedLoginCount >= LOGIN_FAILURE_LIMIT) {
          user.lockedUntil = new Date(now.getTime() + LOGIN_WINDOW_MS);
          await sequelize.models.ActivityLog.create({
            userId: user.id, action: "LoginLocked", detail: "Account locked after failed login attempts", ip,
          }, { transaction });
        }
        await user.save({ fields: ["failedLoginCount", "failedLoginWindowAt", "lockedUntil"], transaction });
        return null;
      }
      user.failedLoginCount = 0;
      user.failedLoginWindowAt = null;
      user.lockedUntil = null;
      const fields = ["failedLoginCount", "failedLoginWindowAt", "lockedUntil"];
      if (needsRehash(user.passwordHash)) {
        await user.setPassword(password);
        fields.push("passwordHash");
      }
      await user.save({ fields, transaction });
      return user;
    });
  }

  async setPassword(password) {
    this.passwordHash = await hashPassword(password);
  }

  // Needs the hash, which the default scope leaves out — reload it here
  // rather than making every caller remember to use the secrets scope.
  async changePassword(currentPassword, newPassword) {
    const withHash = await User.scope("withSecrets").findByPk(this.id, {
      attributes: ["id", "passwordHash"],
    });
    if (!withHash || !(await verifyPassword(currentPassword, withHash.passwordHash))) {
      throw new Error(AUTH_ERRORS.incorrect);
    }
    await this.setPassword(newPassword);
    await this.save({ fields: ["passwordHash"] });
  }
}

User.init(
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    firstName: { type: DataTypes.STRING(100), allowNull: false },
    lastName: { type: DataTypes.STRING(100), allowNull: false },
    email: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: true,
      // Without normalizing, "User@Example.com" and "user@example.com" would
      // register (and log in) as two distinct accounts.
      set(value) {
        this.setDataValue("email", String(value ?? "").trim().toLowerCase());
      },
    },
    role: {
      type: DataTypes.ENUM("Staff", "Admin", "IT Admin"),
      allowNull: false,
      defaultValue: "Staff",
    },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    deletedAt: { type: DataTypes.DATE },
    failedLoginCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    failedLoginWindowAt: { type: DataTypes.DATE },
    lockedUntil: { type: DataTypes.DATE },
    // New sign-ups wait for an Admin to approve them before they can log in.
    isApproved: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    approvedAt: { type: DataTypes.DATE },
    approvedById: { type: DataTypes.INTEGER },
    // Wide enough for imported passport-local-mongoose hashes (~1,110 chars).
    passwordHash: { type: DataTypes.STRING(1200), allowNull: false },

    emailVerified: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    emailVerificationTokenHash: { type: DataTypes.CHAR(64) },
    emailVerificationExpiresAt: { type: DataTypes.DATE },
    passwordResetTokenHash: { type: DataTypes.CHAR(64) },
    passwordResetExpiresAt: { type: DataTypes.DATE },
  },
  {
    sequelize,
    modelName: "User",
    tableName: "users",
    underscored: true,
    // Same spirit as the old `select: false` fields: the password hash and
    // token hashes stay out of normal queries (and anything rendered from
    // them); callers that need to check one use User.scope("withSecrets").
    defaultScope: {
      attributes: {
        exclude: [
          "passwordHash",
          "emailVerificationTokenHash",
          "emailVerificationExpiresAt",
          "passwordResetTokenHash",
          "passwordResetExpiresAt",
        ],
      },
    },
    scopes: {
      withSecrets: { attributes: { include: [] } },
    },
  },
);

User.AUTH_ERRORS = AUTH_ERRORS;
User.needsRehash = needsRehash;

module.exports = User;
