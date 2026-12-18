"use strict";
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("ujiLabMobils", {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER,
      },
      hasilAtas: {
        type: Sequelize.DECIMAL(10, 2),
      },
      hasilTengah: {
        type: Sequelize.DECIMAL(10, 2),
      },
      hasilBawah: {
        type: Sequelize.DECIMAL(10, 2),
      },
      sg: {
        type: Sequelize.DECIMAL(10, 2),
      },
      api: {
        type: Sequelize.DECIMAL(10, 2),
      },
      fotoAtas: {
        type: Sequelize.STRING,
      },
      fotoTengah: {
        type: Sequelize.STRING,
      },
      fotoBawah: {
        type: Sequelize.STRING,
      },
      konfirmasiPenerimaanId: {
        type: Sequelize.INTEGER,
      },
      createdAt: {
        allowNull: false,
        type: Sequelize.DATE,
      },
      updatedAt: {
        allowNull: false,
        type: Sequelize.DATE,
      },
    });
  },
  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable("ujiLabMobils");
  },
};
