"use strict";

const constraintName = "fk-jawabanOpsi-jawaban";
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addConstraint("jawabanObsis", {
      fields: ["jawabanId"],
      type: "foreign key",
      name: constraintName,
      references: {
        //Required field
        table: "jawabans",
        field: "id",
      },
      onDelete: "cascade",
      onUpdate: "cascade",
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeConstraint("jawabanObsis", constraintName);
  },
};
