"use strict";
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("transportirs", "prioritas", {
      type: Sequelize.INTEGER,
      allowNull: true,
    });
    await queryInterface.addColumn("supirs", "prioritas", {
      type: Sequelize.INTEGER,
      allowNull: true,
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeColumn("transportirs", "prioritas");
    await queryInterface.removeColumn("supirs", "prioritas");
  },
};
