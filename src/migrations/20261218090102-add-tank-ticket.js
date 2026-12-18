"use strict";
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("BABongkarTankis", "ukuranCairanAkhir", {
      type: Sequelize.DECIMAL(10, 3),
      allowNull: true,
    });

    await queryInterface.addColumn("BABongkarTankis", "ukuranAirAkhir", {
      type: Sequelize.DECIMAL(10, 3),
      allowNull: true,
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeColumn("BABongkarTankis", "ukuranCairanAkhir");
    await queryInterface.removeColumn("BABongkarTankis", "ukuranAirAkhir");
  },
};
