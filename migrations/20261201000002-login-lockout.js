const { DataTypes } = require("sequelize");

module.exports = {
  async up({ context: queryInterface }) {
    await queryInterface.addColumn("users", "failed_login_count", {
      type: DataTypes.INTEGER, allowNull: false, defaultValue: 0,
    });
    await queryInterface.addColumn("users", "failed_login_window_at", { type: DataTypes.DATE });
    await queryInterface.addColumn("users", "locked_until", { type: DataTypes.DATE });
  },

  async down({ context: queryInterface }) {
    await queryInterface.removeColumn("users", "locked_until");
    await queryInterface.removeColumn("users", "failed_login_window_at");
    await queryInterface.removeColumn("users", "failed_login_count");
  },
};
