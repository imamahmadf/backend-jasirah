"use strict";
const { Model } = require("sequelize");
module.exports = (sequelize, DataTypes) => {
  class sesiTes extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      this.hasMany(models.pertanyaan, { foreignKey: "sesiTesId" });
      this.hasMany(models.percobaan, { foreignKey: "sesiTesId" });
    }
  }
  sesiTes.init(
    {
      nama: DataTypes.STRING,
      deskripsi: DataTypes.TEXT,
      durasi: DataTypes.INTEGER,
      nilaiMin: DataTypes.DECIMAL(10, 2),
    },
    {
      sequelize,
      modelName: "sesiTes",
    },
  );
  return sesiTes;
};
