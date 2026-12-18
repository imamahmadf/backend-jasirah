"use strict";

const constraintName = "fk-jawaban-percobaan";
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addConstraint("jawabans", {
      fields: ["percobaanId"],
      type: "foreign key",
      name: constraintName,
      references: {
        //Required field
        table: "percobaans",
        field: "id",
      },
      onDelete: "cascade",
      onUpdate: "cascade",
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeConstraint("jawabans", constraintName);
  },
};
