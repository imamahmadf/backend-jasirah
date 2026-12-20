"use strict";

const currentDate = new Date();
const statusSuratJalans = [
  {
    status: "TREATMENT",
    createdAt: currentDate,
    updatedAt: currentDate,
    id: 7,
  },
];

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.bulkInsert("statusSuratJalans", statusSuratJalans, {});
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.bulkDelete("statusSuratJalans", null, {});
  },
};
