"use strict";

const currentDate = new Date();
const roleKPBPNs = [
  {
    id: 10,
    name: "gouger",
    createdAt: currentDate,
    updatedAt: currentDate,
  },
  {
    id: 11,
    name: "operator",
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
