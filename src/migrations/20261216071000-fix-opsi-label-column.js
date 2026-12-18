"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const columns = await queryInterface.describeTable("opsis");
    if (columns.laber && !columns.label) {
      await queryInterface.renameColumn("opsis", "laber", "label");
    }
  },

  async down(queryInterface) {
    const columns = await queryInterface.describeTable("opsis");
    if (columns.label && !columns.laber) {
      await queryInterface.renameColumn("opsis", "label", "laber");
    }
  },
};
