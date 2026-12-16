"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const decimal = {
      type: Sequelize.DECIMAL(10, 3),
      allowNull: true,
    };

    await queryInterface.changeColumn("BABongkars", "ukuranCairan", decimal);
    await queryInterface.changeColumn("BABongkars", "ukuranAir", decimal);
    await queryInterface.changeColumn("BABongkarTankis", "ukuranCairan", decimal);
    await queryInterface.changeColumn("BABongkarTankis", "ukuranAir", decimal);
  },

  async down(queryInterface, Sequelize) {
    const integer = {
      type: Sequelize.INTEGER,
      allowNull: true,
    };

    await queryInterface.changeColumn("BABongkars", "ukuranCairan", integer);
    await queryInterface.changeColumn("BABongkars", "ukuranAir", integer);
    await queryInterface.changeColumn("BABongkarTankis", "ukuranCairan", integer);
    await queryInterface.changeColumn("BABongkarTankis", "ukuranAir", integer);
  },
};
