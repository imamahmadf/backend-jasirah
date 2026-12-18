"use strict";
const { Model } = require("sequelize");
module.exports = (sequelize, DataTypes) => {
  class ujiLabMobil extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      // define association here

      this.belongsTo(models.konfirmasiPenerimaan, {
        foreignKey: "konfirmasiPenerimaanId",
      });
    }
  }
  ujiLabMobil.init(
    {
      hasilAtas: DataTypes.DECIMAL(10, 2),
      hasilTengah: DataTypes.DECIMAL(10, 2),
      hasilBawah: DataTypes.DECIMAL(10, 2),
      sg: DataTypes.DECIMAL(10, 2),
      api: DataTypes.DECIMAL(10, 2),
      fotoAtas: DataTypes.STRING,
      fotoTengah: DataTypes.STRING,
      fotoBawah: DataTypes.STRING,
      konfirmasiPenerimaanId: DataTypes.INTEGER,
    },
    {
      sequelize,
      modelName: "ujiLabMobil",
    },
  );
  return ujiLabMobil;
};
