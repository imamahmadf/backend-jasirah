"use strict";

const constraintName = "uq-ujiLabMobil-konfirmasiPenerimaanId";
const indexName = "idx-ujiLabMobil-konfirmasiPenerimaanId";
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    await queryInterface.addIndex(
      "ujiLabMobils",
      ["konfirmasiPenerimaanId"],
      { name: indexName },
    );
    await queryInterface.removeConstraint("ujiLabMobils", constraintName);
  },

  async down(queryInterface) {
    await queryInterface.addConstraint("ujiLabMobils", {
      fields: ["konfirmasiPenerimaanId"],
      type: "unique",
      name: constraintName,
    });
    await queryInterface.removeIndex("ujiLabMobils", indexName);
  },
};
