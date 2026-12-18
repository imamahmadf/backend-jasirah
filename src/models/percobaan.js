"use strict";
const { Model } = require("sequelize");
module.exports = (sequelize, DataTypes) => {
  class percobaan extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      // define association here
      this.belongsTo(models.userKPBPN, { foreignKey: "userKPBPNId" });
      this.belongsTo(models.sesiTes, { foreignKey: "sesiTesId" });
    }
  }
  percobaan.init(
    {
      userKPBPNId: DataTypes.INTEGER,
      sesiTesId: DataTypes.INTEGER,
      waktuMulai: DataTypes.DATE,
      waktuSelesai: DataTypes.DATE,
      nilai: DataTypes.DECIMAL(10, 2),
      status: DataTypes.ENUM("lulus", "tidak lulus", "belum dinilai"),
    },
    {
      sequelize,
      modelName: "percobaan",
    },
  );
  return percobaan;
};
