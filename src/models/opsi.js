"use strict";
const { Model } = require("sequelize");
module.exports = (sequelize, DataTypes) => {
  class opsi extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      // define association here
      this.belongsTo(models.pertanyaan, { foreignKey: "pertanyaanId" });
    }
  }
  opsi.init(
    {
      pertanyaanId: DataTypes.INTEGER,
      label: DataTypes.STRING,
      opsiText: DataTypes.STRING,
      bobot: DataTypes.INTEGER,
      isCorrect: DataTypes.BOOLEAN,
    },
    {
      sequelize,
      modelName: "opsi",
    },
  );
  return opsi;
};
