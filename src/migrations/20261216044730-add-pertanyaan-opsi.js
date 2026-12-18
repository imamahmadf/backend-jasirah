"use strict";

const constraintName = "fk-pertanyaan-opsi";
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addConstraint("opsis", {
      fields: ["pertanyaanId"],
      type: "foreign key",
      name: constraintName,
      references: {
        //Required field
        table: "pertanyaans",
        field: "id",
      },
      onDelete: "cascade",
      onUpdate: "cascade",
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeConstraint("opsis", constraintName);
  },
};
