"use strict";
const { Model } = require("sequelize");
module.exports = (sequelize, DataTypes) => {
  class BABongkar extends Model {
    static associate(models) {
      this.hasMany(models.pengisianTanki, {
        foreignKey: "BABongkarId",
      });
      this.hasMany(models.BABongkarTanki, {
        foreignKey: "BABongkarId",
      });
      this.hasMany(models.ujiLabK3S, {
        foreignKey: "BABongkarId",
        as: "ujiLabK3S",
      });
      this.hasOne(models.BAK3S, {
        foreignKey: "BABongkarId",
        as: "BAK3S",
      });
      this.belongsTo(models.userKPBPN, { foreignKey: "userKPBPNId" });
    }
  }
  BABongkar.init(
    {
      tanggal: DataTypes.DATE,
      ukuranCairan: DataTypes.DECIMAL(10, 3),
      ukuranAir: DataTypes.DECIMAL(10, 3),
      userKPBPNId: DataTypes.INTEGER,
    },
    {
      sequelize,
      modelName: "BABongkar",
    },
  );
  return BABongkar;
};
