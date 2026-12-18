"use strict";
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("pertanyaans", {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER,
      },
      sesiTesId: {
        type: Sequelize.INTEGER,
      },
      pertanyaan: {
        type: Sequelize.TEXT,
      },
      gambar: {
        type: Sequelize.STRING,
      },
      bobot: {
        type: Sequelize.INTEGER,
      },
      noUrut: {
        type: Sequelize.INTEGER,
      },
      tipeSoal: { type: Sequelize.ENUM("single", "multiple") },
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
    await queryInterface.dropTable("pertanyaans");
  },
};
