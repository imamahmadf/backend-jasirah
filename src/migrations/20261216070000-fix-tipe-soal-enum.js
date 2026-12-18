"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.changeColumn("pertanyaans", "tipeSoal", {
      type: Sequelize.ENUM("singgle", "single", "multiple"),
      allowNull: true,
    });

    await queryInterface.sequelize.query(
      "UPDATE `pertanyaans` SET `tipeSoal` = 'single' WHERE `tipeSoal` = 'singgle'",
    );

    await queryInterface.changeColumn("pertanyaans", "tipeSoal", {
      type: Sequelize.ENUM("single", "multiple"),
      allowNull: true,
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.changeColumn("pertanyaans", "tipeSoal", {
      type: Sequelize.ENUM("singgle", "single", "multiple"),
      allowNull: true,
    });

    await queryInterface.sequelize.query(
      "UPDATE `pertanyaans` SET `tipeSoal` = 'singgle' WHERE `tipeSoal` = 'single'",
    );

    await queryInterface.changeColumn("pertanyaans", "tipeSoal", {
      type: Sequelize.ENUM("singgle", "multiple"),
      allowNull: true,
    });
  },
};
