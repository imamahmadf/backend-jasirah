"use strict";
const { Model } = require("sequelize");
module.exports = (sequelize, DataTypes) => {
  class mitra extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      this.hasMany(models.suratJalan, { foreignKey: "mitraId" });
      this.hasMany(models.userKPBPN, { foreignKey: "mitraId" });
      this.hasMany(models.sumurMinyak, { foreignKey: "mitraId" });
      this.hasMany(models.riwayatMitraSumur, { foreignKey: "mitraId" });
      this.hasMany(models.nomorUrutSuratJalanAsal, { foreignKey: "mitraId" });
      this.belongsTo(models.jenisMitra, { foreignKey: "jenisMitraId" });
    }
  }
  mitra.init(
    {
      nama: DataTypes.STRING,
      alamat: DataTypes.STRING,
      npwp: DataTypes.STRING,
      kontak: DataTypes.STRING,
      penanggungJawab: DataTypes.STRING,
      kode: DataTypes.STRING,
      logo: DataTypes.STRING,
      nomorUrut: DataTypes.INTEGER,
      nomorUrutSuratJalan: DataTypes.INTEGER,
      nomorUrutKonfirmasi: DataTypes.INTEGER,
      jenisMitraId: DataTypes.INTEGER,
    },
    {
      sequelize,
      modelName: "mitra",
    },
  );
  return mitra;
};
