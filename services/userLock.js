const { QueryTypes } = require("sequelize");
const { sequelize } = require("../config/db");

// Sequelize's MSSQL dialect does not implement row locks. UPDLOCK holds a
// write-intent lock until commit, serializing login, reset, and unlock work.
async function lockUserByEmail(email, transaction) {
  const rows = await sequelize.query(
    "SELECT id FROM users WITH (UPDLOCK, ROWLOCK) WHERE email = :email",
    { replacements: { email }, type: QueryTypes.SELECT, transaction },
  );
  return rows[0]?.id || null;
}

async function lockUserById(id, transaction) {
  const rows = await sequelize.query(
    "SELECT id FROM users WITH (UPDLOCK, ROWLOCK) WHERE id = :id",
    { replacements: { id }, type: QueryTypes.SELECT, transaction },
  );
  return rows[0]?.id || null;
}

module.exports = { lockUserByEmail, lockUserById };
