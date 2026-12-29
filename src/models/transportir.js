"use strict";
const { Model } = require("sequelize");
module.exports = (sequelize, DataTypes) => {
  class transportir extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      this.hasMany(models.suratJalan, { foreignKey: "transportirId" });
      this.belongsTo(models.jenisTransportir, {
        foreignKey: "jenisTransportirId",
      });
      this.belongsTo(models.satuanVolume, { foreignKey: "satuanVolumeId" });
    }
  }
  transportir.init(
    {
      plat: DataTypes.STRING,
      foto: DataTypes.STRING,
      // supirId: DataTypes.INTEGER,
      kapasitas: DataTypes.INTEGER,
      panjang: DataTypes.DECIMAL(10, 3),
      lebar: DataTypes.DECIMAL(10, 3),
      tinggi: DataTypes.DECIMAL(10, 3),
      factorTank: DataTypes.DECIMAL(10, 3),
      jenisTransportirId: DataTypes.INTEGER,
      satuanVolumeId: DataTypes.INTEGER,
      prioritas: DataTypes.INTEGER,
    },
    {
      sequelize,
      modelName: "transportir",
    },
  );
  return transportir;
};
