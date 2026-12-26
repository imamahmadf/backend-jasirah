"use strict";
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("pengisianTankis", "cairanAwal", {
      type: Sequelize.DECIMAL(10, 3),
      allowNull: true,
    });
    await queryInterface.addColumn("pengisianTankis", "airAwal", {
      type: Sequelize.DECIMAL(10, 3),
      allowNull: true,
    });
    await queryInterface.addColumn("pengisianTankis", "cairanAkhir", {
      type: Sequelize.DECIMAL(10, 3),
      allowNull: true,
    });
    await queryInterface.addColumn("pengisianTankis", "airAkhir", {
      type: Sequelize.DECIMAL(10, 3),
      allowNull: true,
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeColumn("pengisianTankis", "cairanAwal");
    await queryInterface.removeColumn("pengisianTankis", "airAwal");
    await queryInterface.removeColumn("pengisianTankis", "cairanAkhir");
    await queryInterface.removeColumn("pengisianTankis", "airAkhir");
  },
};
