"use strict";
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("percobaans", {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER,
      },
      userKPBPNId: {
        type: Sequelize.INTEGER,
      },
      sesiTesId: {
        type: Sequelize.INTEGER,
      },
      waktuMulai: {
        type: Sequelize.DATE,
      },
      waktuSelesai: {
        type: Sequelize.DATE,
      },
      nilai: {
        type: Sequelize.DECIMAL(10, 2),
      },
      status: {
        type: Sequelize.ENUM("lulus", "tidak lulus"),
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
    await queryInterface.dropTable("percobaans");
  },
};
