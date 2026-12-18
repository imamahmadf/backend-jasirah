"use strict";
const { Model } = require("sequelize");
module.exports = (sequelize, DataTypes) => {
  class jawaban extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      // define association here
    }
  }
  jawaban.init(
    {
      percobaanId: DataTypes.INTEGER,
      pertanyaanId: DataTypes.INTEGER,
      skor: DataTypes.DECIMAL(10, 2),
      isCorrect: DataTypes.BOOLEAN,
    },
    {
      sequelize,
      modelName: "jawaban",
    },
  );
  return jawaban;
};
