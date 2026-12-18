"use strict";
const { Model } = require("sequelize");
module.exports = (sequelize, DataTypes) => {
  class BABongkarTanki extends Model {
    static associate(models) {
      this.belongsTo(models.BABongkar, { foreignKey: "BABongkarId" });
      this.belongsTo(models.tanki, { foreignKey: "tangkiId" });
    }
  }
  BABongkarTanki.init(
    {
      BABongkarId: DataTypes.INTEGER,
      tangkiId: DataTypes.INTEGER,
      ukuranCairan: DataTypes.DECIMAL(10, 3),
      ukuranAir: DataTypes.DECIMAL(10, 3),
      ukuranCairanAkhir: DataTypes.DECIMAL(10, 3),
      ukuranAirAkhir: DataTypes.DECIMAL(10, 3),
    },
    {
      sequelize,
      modelName: "BABongkarTanki",
    },
  );
  return BABongkarTanki;
};
