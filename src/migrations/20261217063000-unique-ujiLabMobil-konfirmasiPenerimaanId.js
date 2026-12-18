"use strict";

const constraintName = "uq-ujiLabMobil-konfirmasiPenerimaanId";
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    await queryInterface.addConstraint("ujiLabMobils", {
      fields: ["konfirmasiPenerimaanId"],
      type: "unique",
      name: constraintName,
    });
  },

  async down(queryInterface) {
    await queryInterface.removeConstraint("ujiLabMobils", constraintName);
  },
};
