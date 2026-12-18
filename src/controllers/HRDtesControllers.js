const {
  sequelize,
  sesiTes,
  pertanyaan,
  opsi,
  percobaan,
  jawaban,
  jawabanObsi,
} = require("../models");

const isValidId = (value) => Number.isInteger(Number(value)) && Number(value) > 0;
const isManager = (req) =>
  (req.user?.roleIds || []).some((id) => [1, 2, 8].includes(Number(id)));

const sendError = (res, err) => {
  console.error(err);
  return res.status(500).json({ error: err.message });
};

const normalizeOptions = (items) => {
  if (!Array.isArray(items)) return null;
  return items.map((item, index) => ({
    label: typeof item.label === "string" ? item.label.trim() : `${index + 1}`,
    opsiText: typeof item.opsiText === "string" ? item.opsiText.trim() : "",
    bobot:
      item.bobot === undefined || item.bobot === null || item.bobot === ""
        ? null
        : Number(item.bobot),
    isCorrect: item.isCorrect === true,
  }));
};

const validateQuestion = (body) => {
  const { pertanyaan: text, tipeSoal } = body;
  const metodePenilaian = body.metodePenilaian || "pertanyaan";
  const bobot = Number(body.bobot);
  const options = normalizeOptions(body.opsi);

  if (typeof text !== "string" || !text.trim()) {
    return { error: "Pertanyaan wajib diisi" };
  }
  if (!Number.isInteger(bobot) || bobot <= 0) {
    return { error: "Bobot harus berupa bilangan bulat lebih dari 0" };
  }
  if (!["single", "multiple"].includes(tipeSoal)) {
    return { error: "Tipe soal harus single atau multiple" };
  }
  if (!["pertanyaan", "opsi"].includes(metodePenilaian)) {
    return { error: "Metode penilaian harus pertanyaan atau opsi" };
  }
  if (metodePenilaian === "opsi" && tipeSoal !== "single") {
    return {
      error: "Penilaian berdasarkan opsi hanya berlaku untuk soal single",
    };
  }
  if (options && options.some((item) => !item.opsiText)) {
    return { error: "Teks setiap opsi wajib diisi" };
  }
  if (
    metodePenilaian === "opsi" &&
    options &&
    (options.some(
      (item) => !Number.isInteger(item.bobot) || item.bobot < 0,
    ) ||
      Math.max(...options.map((item) => item.bobot)) <= 0)
  ) {
    return {
      error:
        "Bobot setiap opsi harus berupa bilangan bulat minimal 0 dan minimal satu opsi harus lebih dari 0",
    };
  }
  if (
    options &&
    (options.filter((item) => item.isCorrect).length === 0 ||
      (tipeSoal === "single" &&
        options.filter((item) => item.isCorrect).length !== 1))
  ) {
    return {
      error:
        tipeSoal === "single"
          ? "Soal single harus memiliki tepat satu jawaban benar"
          : "Soal multiple harus memiliki minimal satu jawaban benar",
    };
  }
  const noUrut = body.noUrut == null ? null : Number(body.noUrut);
  if (noUrut !== null && (!Number.isInteger(noUrut) || noUrut < 0)) {
    return { error: "Nomor urut tidak valid" };
  }

  return {
    values: {
      pertanyaan: text.trim(),
      gambar: body.gambar || null,
      bobot,
      metodePenilaian,
      noUrut,
      tipeSoal,
    },
    options,
  };
};

module.exports = {
  getSesiTes: async (req, res) => {
    try {
      const result = await sesiTes.findAll({ order: [["id", "DESC"]] });
      return res.status(200).json({ result });
    } catch (err) {
      return sendError(res, err);
    }
  },

  getDetailSesiTes: async (req, res) => {
    try {
      if (!isValidId(req.params.sesiTesId)) {
        return res.status(400).json({ error: "ID sesi tes tidak valid" });
      }
      const result = await sesiTes.findByPk(req.params.sesiTesId);
      if (!result) {
        return res.status(404).json({ error: "Sesi tes tidak ditemukan" });
      }
      return res.status(200).json({ result });
    } catch (err) {
      return sendError(res, err);
    }
  },

  createSesiTes: async (req, res) => {
    const { nama, deskripsi, durasi, nilaiMin } = req.body;
    const duration = Number(durasi);
    const minimumScore = Number(nilaiMin);
    if (
      typeof nama !== "string" ||
      !nama.trim() ||
      !Number.isInteger(duration) ||
      duration <= 0 ||
      !Number.isFinite(minimumScore) ||
      minimumScore < 0 ||
      minimumScore > 100
    ) {
      return res.status(400).json({
        error: "Nama, durasi positif, dan nilaiMin antara 0 sampai 100 wajib valid",
      });
    }

    try {
      const result = await sesiTes.create({
        nama: nama.trim(),
        deskripsi: deskripsi || null,
        durasi: duration,
        nilaiMin: minimumScore,
      });
      return res.status(201).json({ result });
    } catch (err) {
      return sendError(res, err);
    }
  },

  updateSesiTes: async (req, res) => {
    const { sesiTesId } = req.params;
    if (!isValidId(sesiTesId)) {
      return res.status(400).json({ error: "ID sesi tes tidak valid" });
    }
    const updates = {};
    if (req.body.nama !== undefined) {
      if (typeof req.body.nama !== "string" || !req.body.nama.trim()) {
        return res.status(400).json({ error: "Nama sesi tes wajib diisi" });
      }
      updates.nama = req.body.nama.trim();
    }
    if (req.body.deskripsi !== undefined) updates.deskripsi = req.body.deskripsi;
    if (req.body.durasi !== undefined) {
      const duration = Number(req.body.durasi);
      if (!Number.isInteger(duration) || duration <= 0) {
        return res.status(400).json({ error: "Durasi harus lebih dari 0 menit" });
      }
      updates.durasi = duration;
    }
    if (req.body.nilaiMin !== undefined) {
      const minimumScore = Number(req.body.nilaiMin);
      if (
        !Number.isFinite(minimumScore) ||
        minimumScore < 0 ||
        minimumScore > 100
      ) {
        return res.status(400).json({ error: "Nilai minimum harus 0 sampai 100" });
      }
      updates.nilaiMin = minimumScore;
    }
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: "Tidak ada data yang diperbarui" });
    }

    try {
      const result = await sesiTes.findByPk(sesiTesId);
      if (!result) {
        return res.status(404).json({ error: "Sesi tes tidak ditemukan" });
      }
      await result.update(updates);
      return res.status(200).json({ result });
    } catch (err) {
      return sendError(res, err);
    }
  },

  deleteSesiTes: async (req, res) => {
    try {
      if (!isValidId(req.params.sesiTesId)) {
        return res.status(400).json({ error: "ID sesi tes tidak valid" });
      }
      const result = await sesiTes.findByPk(req.params.sesiTesId);
      if (!result) {
        return res.status(404).json({ error: "Sesi tes tidak ditemukan" });
      }
      await result.destroy();
      return res.status(200).json({ message: "Sesi tes berhasil dihapus" });
    } catch (err) {
      return sendError(res, err);
    }
  },

  getPertanyaan: async (req, res) => {
    try {
      if (!isValidId(req.params.sesiTesId)) {
        return res.status(400).json({ error: "ID sesi tes tidak valid" });
      }
      const result = await pertanyaan.findAll({
        where: { sesiTesId: req.params.sesiTesId },
        attributes: [
          "id",
          "sesiTesId",
          "pertanyaan",
          "gambar",
          "bobot",
          "metodePenilaian",
          "noUrut",
          "tipeSoal",
        ],
        include: [
          {
            model: opsi,
            attributes: [
              "id",
              "pertanyaanId",
              "label",
              "opsiText",
              ...(isManager(req) ? ["bobot"] : []),
              ...(isManager(req) ? ["isCorrect"] : []),
            ],
          },
        ],
        order: [["noUrut", "ASC"], ["id", "ASC"]],
      });
      const ordered = result.map((question) => {
        const data = question.toJSON();
        if (Array.isArray(data.opsis)) {
          data.opsis.sort((a, b) => a.id - b.id);
        }
        return data;
      });
      return res.status(200).json({ result: ordered });
    } catch (err) {
      return sendError(res, err);
    }
  },

  createPertanyaan: async (req, res) => {
    const { sesiTesId } = req.params;
    if (!isValidId(sesiTesId)) {
      return res.status(400).json({ error: "ID sesi tes tidak valid" });
    }
    const validated = validateQuestion(req.body);
    if (validated.error || !validated.options) {
      return res.status(400).json({
        error: validated.error || "Daftar opsi wajib diberikan",
      });
    }

    try {
      const parent = await sesiTes.findByPk(sesiTesId);
      if (!parent) {
        return res.status(404).json({ error: "Sesi tes tidak ditemukan" });
      }
      const result = await sequelize.transaction(async (transaction) => {
        const createdQuestion = await pertanyaan.create(
          { ...validated.values, sesiTesId },
          { transaction },
        );
        await opsi.bulkCreate(
          validated.options.map((item) => ({
            ...item,
            pertanyaanId: createdQuestion.id,
          })),
          { transaction },
        );
        return createdQuestion;
      });
      return res.status(201).json({ result });
    } catch (err) {
      return sendError(res, err);
    }
  },

  updatePertanyaan: async (req, res) => {
    const { pertanyaanId } = req.params;
    if (!isValidId(pertanyaanId)) {
      return res.status(400).json({ error: "ID pertanyaan tidak valid" });
    }
    try {
      const existing = await pertanyaan.findByPk(pertanyaanId);
      if (!existing) {
        return res.status(404).json({ error: "Pertanyaan tidak ditemukan" });
      }
      const mergedQuestion = {
        pertanyaan: req.body.pertanyaan ?? existing.pertanyaan,
        bobot: req.body.bobot ?? existing.bobot,
        metodePenilaian:
          req.body.metodePenilaian ?? existing.metodePenilaian ?? "pertanyaan",
        tipeSoal: req.body.tipeSoal ?? existing.tipeSoal,
        opsi: req.body.opsi,
      };
      let validated;
      if (req.body.opsi !== undefined) {
        validated = validateQuestion(mergedQuestion);
        if (validated.error || !validated.options) {
          return res.status(400).json({
            error: validated.error || "Daftar opsi harus berupa array",
          });
        }
      } else {
        if (
          typeof mergedQuestion.pertanyaan !== "string" ||
          !mergedQuestion.pertanyaan.trim()
        ) {
          return res.status(400).json({ error: "Pertanyaan wajib diisi" });
        }
        if (
          !Number.isInteger(Number(mergedQuestion.bobot)) ||
          Number(mergedQuestion.bobot) <= 0
        ) {
          return res.status(400).json({ error: "Bobot harus lebih dari 0" });
        }
        if (!["single", "multiple"].includes(mergedQuestion.tipeSoal)) {
          return res.status(400).json({
            error: "Tipe soal harus single atau multiple",
          });
        }
        if (!["pertanyaan", "opsi"].includes(mergedQuestion.metodePenilaian)) {
          return res.status(400).json({
            error: "Metode penilaian harus pertanyaan atau opsi",
          });
        }
        if (
          mergedQuestion.metodePenilaian === "opsi" &&
          mergedQuestion.tipeSoal !== "single"
        ) {
          return res.status(400).json({
            error: "Penilaian berdasarkan opsi hanya berlaku untuk soal single",
          });
        }
        if (
          req.body.metodePenilaian === "opsi" &&
          existing.metodePenilaian !== "opsi"
        ) {
          return res.status(400).json({
            error:
              "Daftar opsi harus dikirim untuk mengatur penilaian berdasarkan opsi",
          });
        }
      }

      const updates = {};
      [
        "pertanyaan",
        "gambar",
        "bobot",
        "metodePenilaian",
        "noUrut",
        "tipeSoal",
      ].forEach((key) => {
        if (req.body[key] !== undefined) updates[key] = req.body[key];
      });
      if (updates.pertanyaan !== undefined) {
        updates.pertanyaan = updates.pertanyaan.trim();
      }
      if (updates.bobot !== undefined) updates.bobot = Number(updates.bobot);
      if (updates.noUrut !== undefined) {
        if (updates.noUrut !== null && updates.noUrut !== "") {
          updates.noUrut = Number(updates.noUrut);
          if (!Number.isInteger(updates.noUrut) || updates.noUrut < 0) {
            return res.status(400).json({ error: "Nomor urut tidak valid" });
          }
        } else {
          updates.noUrut = null;
        }
      }
      if (Object.keys(updates).length === 0 && req.body.opsi === undefined) {
        return res.status(400).json({ error: "Tidak ada data yang diperbarui" });
      }

      const result = await sequelize.transaction(async (transaction) => {
        await existing.update(updates, { transaction });
        if (validated?.options) {
          await opsi.destroy({ where: { pertanyaanId }, transaction });
          await opsi.bulkCreate(
            validated.options.map((item) => ({ ...item, pertanyaanId })),
            { transaction },
          );
        }
        return existing;
      });
      return res.status(200).json({ result });
    } catch (err) {
      return sendError(res, err);
    }
  },

  deletePertanyaan: async (req, res) => {
    try {
      if (!isValidId(req.params.pertanyaanId)) {
        return res.status(400).json({ error: "ID pertanyaan tidak valid" });
      }
      const result = await pertanyaan.findByPk(req.params.pertanyaanId);
      if (!result) {
        return res.status(404).json({ error: "Pertanyaan tidak ditemukan" });
      }
      await result.destroy();
      return res.status(200).json({ message: "Pertanyaan berhasil dihapus" });
    } catch (err) {
      return sendError(res, err);
    }
  },

  mulaiPercobaan: async (req, res) => {
    const { sesiTesId } = req.params;
    const userKPBPNId = Number(req.user?.id);
    if (!isValidId(sesiTesId) || !isValidId(userKPBPNId)) {
      return res.status(400).json({ error: "ID sesi tes atau pengguna tidak valid" });
    }

    try {
      const testSession = await sesiTes.findByPk(sesiTesId);
      if (!testSession) {
        return res.status(404).json({ error: "Sesi tes tidak ditemukan" });
      }
      let result = await percobaan.findOne({
        where: { sesiTesId, userKPBPNId, waktuSelesai: null },
        order: [["waktuMulai", "DESC"]],
      });
      if (!result) {
        result = await percobaan.create({
          sesiTesId,
          userKPBPNId,
          waktuMulai: new Date(),
        });
      }
      const questions = await pertanyaan.findAll({
        where: { sesiTesId },
        attributes: [
          "id",
          "sesiTesId",
          "pertanyaan",
          "gambar",
          "bobot",
          "metodePenilaian",
          "noUrut",
          "tipeSoal",
        ],
        include: [
          {
            model: opsi,
            attributes: ["id", "pertanyaanId", "label", "opsiText"],
          },
        ],
        order: [["noUrut", "ASC"], ["id", "ASC"]],
      });
      return res.status(200).json({
        result,
        sesiTes: testSession,
        pertanyaan: questions,
      });
    } catch (err) {
      return sendError(res, err);
    }
  },

  selesaiPercobaan: async (req, res) => {
    const { percobaanId } = req.params;
    const userKPBPNId = Number(req.user?.id);
    const answers = req.body.jawaban;
    if (!isValidId(percobaanId) || !isValidId(userKPBPNId)) {
      return res.status(400).json({ error: "ID percobaan atau pengguna tidak valid" });
    }
    if (!Array.isArray(answers)) {
      return res.status(400).json({ error: "Jawaban harus berupa array" });
    }

    try {
      const attempt = await percobaan.findOne({
        where: { id: percobaanId, userKPBPNId },
      });
      if (!attempt) {
        return res.status(404).json({ error: "Percobaan tidak ditemukan" });
      }
      if (attempt.waktuSelesai) {
        return res.status(409).json({ error: "Percobaan sudah diselesaikan" });
      }
      const testSession = await sesiTes.findByPk(attempt.sesiTesId);
      if (!testSession) {
        return res.status(404).json({ error: "Sesi tes tidak ditemukan" });
      }
      const expiresAt =
        new Date(attempt.waktuMulai).getTime() +
        Number(testSession.durasi) * 60 * 1000;
      const expired = Date.now() > expiresAt;
      const submittedAnswers = expired ? [] : answers;
      const questions = await pertanyaan.findAll({
        where: { sesiTesId: attempt.sesiTesId },
      });
      if (questions.length === 0) {
        return res.status(400).json({ error: "Sesi tes belum memiliki pertanyaan" });
      }

      const answerMap = new Map();
      for (const answer of submittedAnswers) {
        if (
          !isValidId(answer.pertanyaanId) ||
          !Array.isArray(answer.opsiIds) ||
          answer.opsiIds.some((id) => !isValidId(id))
        ) {
          return res.status(400).json({
            error: "Setiap jawaban harus memiliki pertanyaanId dan array opsiIds yang valid",
          });
        }
        if (
          answerMap.has(Number(answer.pertanyaanId)) ||
          new Set(answer.opsiIds.map(Number)).size !== answer.opsiIds.length
        ) {
          return res.status(400).json({ error: "Jawaban atau opsi duplikat" });
        }
        answerMap.set(Number(answer.pertanyaanId), answer.opsiIds.map(Number));
      }
      const questionIds = questions.map((question) => Number(question.id));
      if ([...answerMap.keys()].some((id) => !questionIds.includes(id))) {
        return res.status(400).json({
          error: "Jawaban berisi pertanyaan yang bukan bagian dari sesi tes",
        });
      }

      const options = await opsi.findAll({
        where: { pertanyaanId: questionIds },
        attributes: ["id", "pertanyaanId", "isCorrect", "bobot"],
      });
      const optionsByQuestion = new Map();
      options.forEach((option) => {
        const questionId = Number(option.pertanyaanId);
        if (!optionsByQuestion.has(questionId)) {
          optionsByQuestion.set(questionId, []);
        }
        optionsByQuestion.get(questionId).push(option);
      });
      const allOptionIds = new Set(options.map((option) => Number(option.id)));
      for (const selectedIds of answerMap.values()) {
        if (selectedIds.some((id) => !allOptionIds.has(id))) {
          return res.status(400).json({ error: "Opsi jawaban tidak valid" });
        }
      }

      let totalWeight = 0;
      let earnedWeight = 0;
      const answerRows = [];
      const selectedOptionRows = [];
      for (const question of questions) {
        const questionId = Number(question.id);
        const questionOptions = optionsByQuestion.get(questionId) || [];
        const correctIds = questionOptions
          .filter((option) => option.isCorrect)
          .map((option) => Number(option.id))
          .sort((a, b) => a - b);
        const selectedIds = (answerMap.get(questionId) || []).sort(
          (a, b) => a - b,
        );
        const optionWeighted = (question.metodePenilaian || "pertanyaan") === "opsi";
        if (optionWeighted && selectedIds.length > 1) {
          return res.status(400).json({
            error:
              "Soal dengan penilaian berdasarkan opsi hanya boleh memilih satu opsi",
          });
        }
        if (
          selectedIds.some(
            (id) =>
              !questionOptions.some((option) => Number(option.id) === id),
          )
        ) {
          return res.status(400).json({
            error: "Opsi jawaban tidak sesuai dengan pertanyaannya",
          });
        }
        const isCorrect =
          correctIds.length > 0 &&
          correctIds.length === selectedIds.length &&
          correctIds.every((id, index) => id === selectedIds[index]);
        if (
          optionWeighted &&
          questionOptions.some(
            (option) =>
              option.bobot === null ||
              option.bobot === undefined ||
              !Number.isInteger(Number(option.bobot)) ||
              Number(option.bobot) < 0,
          )
        ) {
          return res.status(400).json({
            error: "Bobot semua opsi harus berupa bilangan bulat minimal 0",
          });
        }
        const weight = optionWeighted
          ? Math.max(...questionOptions.map((option) => Number(option.bobot)))
          : Number(question.bobot);
        if (!Number.isFinite(weight) || weight <= 0) {
          return res.status(400).json({
            error: optionWeighted
              ? "Bobot opsi harus memiliki nilai maksimum lebih dari 0"
              : "Bobot semua pertanyaan harus lebih dari 0",
          });
        }
        totalWeight += weight;
        const selectedOption = optionWeighted
          ? questionOptions.find(
              (option) => Number(option.id) === selectedIds[0],
            )
          : null;
        const earned = optionWeighted
          ? selectedOption
            ? Number(selectedOption.bobot)
            : 0
          : isCorrect
            ? weight
            : 0;
        earnedWeight += earned;
        answerRows.push({
          percobaanId: attempt.id,
          pertanyaanId: questionId,
          skor: earned,
          isCorrect,
        });
        selectedIds.forEach((opsiId) =>
          selectedOptionRows.push({ opsiId, questionId }),
        );
      }
      const score = Number(((earnedWeight / totalWeight) * 100).toFixed(2));
      const status = score >= Number(testSession.nilaiMin) ? "lulus" : "tidak lulus";

      const result = await sequelize.transaction(async (transaction) => {
        const savedAnswers = [];
        for (const answer of answerRows) {
          savedAnswers.push(
            await jawaban.create(answer, { transaction }),
          );
        }
        const selectedRows = [];
        savedAnswers.forEach((savedAnswer, index) => {
          const questionId = answerRows[index].pertanyaanId;
          selectedOptionRows
            .filter((item) => item.questionId === questionId)
            .forEach((item) =>
              selectedRows.push({
                jawabanId: savedAnswer.id,
                opsiId: item.opsiId,
              }),
            );
        });
        if (selectedRows.length > 0) {
          await jawabanObsi.bulkCreate(selectedRows, { transaction });
        }
        await attempt.update(
          { waktuSelesai: new Date(), nilai: score, status },
          { transaction },
        );
        return attempt;
      });
      return res.status(200).json({ result, nilai: score, status, expired });
    } catch (err) {
      return sendError(res, err);
    }
  },

  getRiwayatPercobaan: async (req, res) => {
    const userKPBPNId = Number(req.user?.id);
    if (!isValidId(userKPBPNId)) {
      return res.status(400).json({ error: "ID pengguna tidak valid" });
    }
    try {
      const result = await percobaan.findAll({
        where: { userKPBPNId },
        include: [{ model: sesiTes, attributes: ["id", "nama", "nilaiMin"] }],
        order: [["waktuMulai", "DESC"]],
      });
      return res.status(200).json({ result });
    } catch (err) {
      return sendError(res, err);
    }
  },

  getHasilPercobaan: async (req, res) => {
    try {
      if (!isValidId(req.params.percobaanId)) {
        return res.status(400).json({ error: "ID percobaan tidak valid" });
      }
      const where = { id: req.params.percobaanId };
      if (!isManager(req)) where.userKPBPNId = Number(req.user?.id);
      const result = await percobaan.findOne({
        where,
        include: [{ model: sesiTes, attributes: ["id", "nama", "nilaiMin"] }],
      });
      if (!result) {
        return res.status(404).json({ error: "Percobaan tidak ditemukan" });
      }
      const [questionRows, answerRows] = await Promise.all([
        pertanyaan.findAll({
          where: { sesiTesId: result.sesiTesId },
          attributes: [
            "id",
            "pertanyaan",
            "gambar",
            "bobot",
            "metodePenilaian",
            "noUrut",
            "tipeSoal",
          ],
          include: [
            {
              model: opsi,
              attributes: [
                "id",
                "label",
                "opsiText",
                ...(isManager(req) || result.waktuSelesai ? ["bobot"] : []),
                ...(result.waktuSelesai ? ["isCorrect"] : []),
              ],
            },
          ],
          order: [["noUrut", "ASC"], ["id", "ASC"]],
        }),
        jawaban.findAll({
          where: { percobaanId: result.id },
          attributes: ["id", "pertanyaanId", "skor", "isCorrect"],
        }),
      ]);
      const selectedOptionRows = answerRows.length
        ? await jawabanObsi.findAll({
            where: { jawabanId: answerRows.map((answer) => answer.id) },
            attributes: ["jawabanId", "opsiId"],
          })
        : [];
      const answersByQuestion = new Map(
        answerRows.map((answer) => [Number(answer.pertanyaanId), answer]),
      );
      const selectedOptionsByAnswer = new Map();
      selectedOptionRows.forEach((selection) => {
        const answerId = Number(selection.jawabanId);
        if (!selectedOptionsByAnswer.has(answerId)) {
          selectedOptionsByAnswer.set(answerId, []);
        }
        selectedOptionsByAnswer.get(answerId).push(Number(selection.opsiId));
      });
      const questions = questionRows.map((question) => {
        const questionData =
          typeof question.toJSON === "function" ? question.toJSON() : question;
        const answer = answersByQuestion.get(Number(questionData.id));
        const selectedOptionIds = answer
          ? selectedOptionsByAnswer.get(Number(answer.id)) || []
          : [];
        return {
          ...questionData,
          jawaban: answer
            ? {
                skor: answer.skor,
                isCorrect: answer.isCorrect,
              }
            : null,
          opsis: (questionData.opsis || []).map((option) => ({
            ...option,
            isSelected: selectedOptionIds.includes(Number(option.id)),
          })),
        };
      });
      return res.status(200).json({ result, pertanyaan: questions });
    } catch (err) {
      return sendError(res, err);
    }
  },

  getHasilSesiTes: async (req, res) => {
    try {
      if (!isValidId(req.params.sesiTesId)) {
        return res.status(400).json({ error: "ID sesi tes tidak valid" });
      }
      const result = await percobaan.findAll({
        where: { sesiTesId: req.params.sesiTesId },
        include: [{ model: sesiTes, attributes: ["id", "nama", "nilaiMin"] }],
        order: [["waktuMulai", "DESC"]],
      });
      return res.status(200).json({ result });
    } catch (err) {
      return sendError(res, err);
    }
  },
};
