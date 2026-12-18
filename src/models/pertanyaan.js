"use strict";
const { Model } = require("sequelize");
module.exports = (sequelize, DataTypes) => {
  class pertanyaan extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      this.belongsTo(models.sesiTes, { foreignKey: "sesiTesId" });
      this.hasMany(models.opsi, { foreignKey: "pertanyaanId" });
    }
  }
  pertanyaan.init(
    {
      sesiTesId: DataTypes.INTEGER,
      pertanyaan: DataTypes.TEXT,
      gambar: DataTypes.STRING,
      bobot: DataTypes.INTEGER,
      metodePenilaian: DataTypes.ENUM("pertanyaan", "opsi"),
      noUrut: DataTypes.INTEGER,
      tipeSoal: DataTypes.ENUM("single", "multiple"),
    },
    {
      sequelize,
      modelName: "pertanyaan",
    },
  );
  return pertanyaan;
};
