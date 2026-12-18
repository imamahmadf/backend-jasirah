"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("pertanyaans", "metodePenilaian", {
      type: Sequelize.ENUM("pertanyaan", "opsi"),
      allowNull: false,
      defaultValue: "pertanyaan",
    });
    await queryInterface.addColumn("opsis", "bobot", {
      type: Sequelize.INTEGER,
      allowNull: true,
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn("opsis", "bobot");
    await queryInterface.removeColumn("pertanyaans", "metodePenilaian");
  },
};
