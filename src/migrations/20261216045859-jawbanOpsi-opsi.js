"use strict";

const constraintName = "fk-jawabanOpsi-opsi";
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addConstraint("jawabanObsis", {
      fields: ["opsiId"],
      type: "foreign key",
      name: constraintName,
      references: {
        //Required field
        table: "opsis",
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
