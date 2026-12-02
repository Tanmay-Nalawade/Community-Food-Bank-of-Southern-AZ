const { DataTypes } = require("sequelize");

module.exports = {
  async up({ context: queryInterface }) {
    await queryInterface.addColumn("users", "deleted_at", { type: DataTypes.DATE });
  },

  async down({ context: queryInterface }) {
    await queryInterface.removeColumn("users", "deleted_at");
  },
};
