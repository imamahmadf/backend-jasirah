"use strict";

const constraintName = "fk-percobaan-userKPBPN";
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addConstraint("percobaans", {
      fields: ["userKPBPNId"],
      type: "foreign key",
      name: constraintName,
      references: {
        //Required field
        table: "userKPBPNs",
        field: "id",
      },
      onDelete: "cascade",
      onUpdate: "cascade",
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeConstraint("percobaans", constraintName);
  },
};
