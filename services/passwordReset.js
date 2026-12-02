const { issueToken } = require("../utils/authTokens");
const { sendPasswordResetEmail } = require("./email/accountNotifications");

const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;

async function sendPasswordReset(user) {
  const { token, tokenHash, expiresAt } = issueToken(RESET_TOKEN_TTL_MS);
  user.passwordResetTokenHash = tokenHash;
  user.passwordResetExpiresAt = expiresAt;
  await user.save({ fields: ["passwordResetTokenHash", "passwordResetExpiresAt"] });
  await sendPasswordResetEmail(user, token);
}

module.exports = { sendPasswordReset };
