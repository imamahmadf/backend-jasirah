"use strict";

const currentDate = new Date();
const roleKPBPNs = [
  {
    id: 12,
    name: "kandidat",
    createdAt: currentDate,
    updatedAt: currentDate,
  },
];

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.bulkInsert("roleKPBPNs", roleKPBPNs, {});
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.bulkDelete("roleKPBPNs", null, {});
  },
};
