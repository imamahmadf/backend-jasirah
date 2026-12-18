jest.mock("../../models", () => ({
  sequelize: {
    transaction: jest.fn(async (callback) => callback({})),
  },
  sesiTes: {
    findByPk: jest.fn(),
  },
  pertanyaan: {
    findAll: jest.fn(),
  },
  opsi: {
    findAll: jest.fn(),
  },
  percobaan: {
    findOne: jest.fn(),
  },
  jawaban: {
    create: jest.fn(),
    findAll: jest.fn(),
  },
  jawabanObsi: {
    findAll: jest.fn(),
    bulkCreate: jest.fn(),
  },
}));

const HRDtesControllers = require("../HRDtesControllers");
const {
  sesiTes,
  pertanyaan,
  opsi,
  percobaan,
  jawaban,
  jawabanObsi,
} = require("../../models");

describe("HRD tes controllers", () => {
  let req;
  let res;

  beforeEach(() => {
    jest.clearAllMocks();
    req = {
      body: {},
      params: {},
      user: { id: 7 },
    };
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
  });

  it("does not expose correct-option flags when returning questions", async () => {
    req.params.sesiTesId = "3";
    const question = {
      toJSON: () => ({
        id: 1,
        opsis: [{ id: 8, label: "A", opsiText: "Pilihan", isCorrect: true }],
      }),
    };
    pertanyaan.findAll.mockResolvedValue([question]);

    await HRDtesControllers.getPertanyaan(req, res);

    expect(pertanyaan.findAll).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { sesiTesId: "3" },
        include: [
          expect.objectContaining({
            attributes: ["id", "pertanyaanId", "label", "opsiText"],
          }),
        ],
      }),
    );
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it("returns selected and correct options for a completed attempt", async () => {
    req.params.percobaanId = "12";
    const attempt = {
      id: 12,
      sesiTesId: 3,
      waktuSelesai: new Date("2026-12-16T05:00:00.000Z"),
    };
    percobaan.findOne.mockResolvedValue(attempt);
    pertanyaan.findAll.mockResolvedValue([
      {
        toJSON: () => ({
          id: 1,
          pertanyaan: "Pilih jawaban",
          opsis: [
            { id: 10, label: "A", opsiText: "Benar", isCorrect: true },
            { id: 11, label: "B", opsiText: "Salah", isCorrect: false },
          ],
        }),
      },
    ]);
    jawaban.findAll.mockResolvedValue([
      { id: 100, pertanyaanId: 1, skor: 1, isCorrect: true },
    ]);
    jawabanObsi.findAll.mockResolvedValue([{ jawabanId: 100, opsiId: 10 }]);

    await HRDtesControllers.getHasilPercobaan(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      result: attempt,
      pertanyaan: [
        {
          id: 1,
          pertanyaan: "Pilih jawaban",
          jawaban: { skor: 1, isCorrect: true },
          opsis: [
            {
              id: 10,
              label: "A",
              opsiText: "Benar",
              isCorrect: true,
              isSelected: true,
            },
            {
              id: 11,
              label: "B",
              opsiText: "Salah",
              isCorrect: false,
              isSelected: false,
            },
          ],
        },
      ],
    });
  });

  it("does not expose correct options for an unfinished attempt", async () => {
    req.params.percobaanId = "12";
    percobaan.findOne.mockResolvedValue({
      id: 12,
      sesiTesId: 3,
      waktuSelesai: null,
    });
    pertanyaan.findAll.mockResolvedValue([
      {
        toJSON: () => ({
          id: 1,
          pertanyaan: "Pilih jawaban",
          opsis: [{ id: 10, label: "A", opsiText: "Pilihan" }],
        }),
      },
    ]);
    jawaban.findAll.mockResolvedValue([]);

    await HRDtesControllers.getHasilPercobaan(req, res);

    expect(pertanyaan.findAll).toHaveBeenCalledWith(
      expect.objectContaining({
        include: [
          expect.objectContaining({
            attributes: ["id", "label", "opsiText"],
          }),
        ],
      }),
    );
    expect(res.json).toHaveBeenCalledWith({
      result: expect.objectContaining({ waktuSelesai: null }),
      pertanyaan: [
        {
          id: 1,
          pertanyaan: "Pilih jawaban",
          jawaban: null,
          opsis: [{ id: 10, label: "A", opsiText: "Pilihan", isSelected: false }],
        },
      ],
    });
  });

  it("grades exact multiple-choice selections as a weighted percentage", async () => {
    req.params.percobaanId = "12";
    req.body.jawaban = [
      { pertanyaanId: 1, opsiIds: [10] },
      { pertanyaanId: 2, opsiIds: [20] },
    ];
    const attempt = {
      id: 12,
      sesiTesId: 3,
      update: jest.fn().mockResolvedValue(),
    };
    percobaan.findOne.mockResolvedValue(attempt);
    pertanyaan.findAll.mockResolvedValue([
      { id: 1, bobot: 1 },
      { id: 2, bobot: 3 },
    ]);
    opsi.findAll.mockResolvedValue([
      { id: 10, pertanyaanId: 1, isCorrect: true },
      { id: 20, pertanyaanId: 2, isCorrect: false },
      { id: 21, pertanyaanId: 2, isCorrect: true },
    ]);
    sesiTes.findByPk.mockResolvedValue({ nilaiMin: 50 });
    jawaban.create
      .mockResolvedValueOnce({ id: 101 })
      .mockResolvedValueOnce({ id: 102 });

    await HRDtesControllers.selesaiPercobaan(req, res);

    expect(attempt.update).toHaveBeenCalledWith(
      expect.objectContaining({ nilai: 25, status: "tidak lulus" }),
      expect.any(Object),
    );
    expect(jawabanObsi.bulkCreate).toHaveBeenCalledWith(
      [
        { jawabanId: 101, opsiId: 10 },
        { jawabanId: 102, opsiId: 20 },
      ],
      expect.any(Object),
    );
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ nilai: 25, status: "tidak lulus" }),
    );
  });

  it("uses the selected option weight and maximum option weight for option scoring", async () => {
    req.params.percobaanId = "12";
    req.body.jawaban = [{ pertanyaanId: 1, opsiIds: [11] }];
    const attempt = {
      id: 12,
      sesiTesId: 3,
      waktuMulai: new Date(),
      update: jest.fn().mockResolvedValue(),
    };
    percobaan.findOne.mockResolvedValue(attempt);
    pertanyaan.findAll.mockResolvedValue([
      { id: 1, bobot: 10, metodePenilaian: "opsi" },
    ]);
    opsi.findAll.mockResolvedValue([
      { id: 10, pertanyaanId: 1, isCorrect: true, bobot: 5 },
      { id: 11, pertanyaanId: 1, isCorrect: false, bobot: 2 },
    ]);
    sesiTes.findByPk.mockResolvedValue({ nilaiMin: 50, durasi: 30 });
    jawaban.create.mockResolvedValue({ id: 101 });

    await HRDtesControllers.selesaiPercobaan(req, res);

    expect(jawaban.create).toHaveBeenCalledWith(
      expect.objectContaining({ skor: 2, isCorrect: false }),
      expect.any(Object),
    );
    expect(attempt.update).toHaveBeenCalledWith(
      expect.objectContaining({ nilai: 40, status: "tidak lulus" }),
      expect.any(Object),
    );
  });

  it("rejects multiple selections for option-weighted questions", async () => {
    req.params.percobaanId = "12";
    req.body.jawaban = [{ pertanyaanId: 1, opsiIds: [10, 11] }];
    percobaan.findOne.mockResolvedValue({
      id: 12,
      sesiTesId: 3,
      waktuMulai: new Date(),
    });
    pertanyaan.findAll.mockResolvedValue([
      { id: 1, bobot: 1, metodePenilaian: "opsi" },
    ]);
    sesiTes.findByPk.mockResolvedValue({ nilaiMin: 50, durasi: 30 });
    opsi.findAll.mockResolvedValue([
      { id: 10, pertanyaanId: 1, isCorrect: true, bobot: 5 },
      { id: 11, pertanyaanId: 1, isCorrect: false, bobot: 2 },
    ]);

    await HRDtesControllers.selesaiPercobaan(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      error:
        "Soal dengan penilaian berdasarkan opsi hanya boleh memilih satu opsi",
    });
  });
});
