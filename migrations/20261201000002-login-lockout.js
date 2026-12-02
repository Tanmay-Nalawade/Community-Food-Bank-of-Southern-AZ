const { DataTypes } = require("sequelize");

module.exports = {
  async up({ context: queryInterface }) {
    // SQL Server represents Sequelize ENUMs with a generated CHECK constraint.
    await queryInterface.sequelize.query(`
      DECLARE @constraint sysname;
      SELECT @constraint = name FROM sys.check_constraints
      WHERE parent_object_id = OBJECT_ID('dbo.activity_logs')
        AND parent_column_id = COLUMNPROPERTY(OBJECT_ID('dbo.activity_logs'), 'action', 'ColumnId');
      IF @constraint IS NOT NULL
      BEGIN
        DECLARE @sql nvarchar(max) = N'ALTER TABLE dbo.activity_logs DROP CONSTRAINT ' + QUOTENAME(@constraint);
        EXEC sp_executesql @sql;
      END;
      ALTER TABLE dbo.activity_logs ADD CONSTRAINT ck_activity_logs_action
        CHECK (action IN ('Login', 'Logout', 'RoleSwitch', 'LoginLocked', 'LoginUnlocked'));
    `);
    await queryInterface.addColumn("users", "failed_login_count", {
      type: DataTypes.INTEGER, allowNull: false, defaultValue: 0,
    });
    await queryInterface.addColumn("users", "failed_login_window_at", { type: DataTypes.DATE });
    await queryInterface.addColumn("users", "locked_until", { type: DataTypes.DATE });
  },

  async down({ context: queryInterface }) {
    await queryInterface.sequelize.query(`
      IF EXISTS (SELECT 1 FROM dbo.activity_logs WHERE action IN ('LoginLocked', 'LoginUnlocked'))
        THROW 50000, 'Cannot roll back: login lockout audit events exist.', 1;
      ALTER TABLE dbo.activity_logs DROP CONSTRAINT ck_activity_logs_action;
      ALTER TABLE dbo.activity_logs ADD CONSTRAINT ck_activity_logs_action
        CHECK (action IN ('Login', 'Logout', 'RoleSwitch'));
    `);
    await queryInterface.removeColumn("users", "locked_until");
    await queryInterface.removeColumn("users", "failed_login_window_at");
    await queryInterface.removeColumn("users", "failed_login_count");
  },
};
