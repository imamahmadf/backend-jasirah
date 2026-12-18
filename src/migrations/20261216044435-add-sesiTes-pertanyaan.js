"use strict";

const constraintName = "fk-sesiTes-pertanyaan";
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addConstraint("pertanyaans", {
      fields: ["sesiTesId"],
      type: "foreign key",
      name: constraintName,
      references: {
        //Required field
        table: "sesiTes",
        field: "id",
      },
      onDelete: "cascade",
      onUpdate: "cascade",
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeConstraint("pertanyaans", constraintName);
  },
};
