const {
  buildKonfirmasiPenerimaanRenderData,
} = require("../konfirmasiPenerimaanDocx");

describe("buildKonfirmasiPenerimaanRenderData", () => {
  it("provides surat jalan volume and unit as kapasitasMobil", () => {
    const renderData = buildKonfirmasiPenerimaanRenderData({
      suratJalan: {
        volume: 1250,
        satuanVolume: { satuan: "Liter" },
      },
    });

    expect(renderData.kapasitasMobil).toBe("1.250 Liter");
    expect(renderData.KapasitasMobil).toBe("1.250 Liter");
  });

  it("uses the confirmation date and entered time for the document", () => {
    const selectedDate = new Date(2026, 11, 25, 12);
    const renderData = buildKonfirmasiPenerimaanRenderData({
      createdAt: new Date(2026, 11, 27, 12),
      tanggal: selectedDate,
      jamKedatangan: "09:45:00",
    });

    expect(renderData).toMatchObject({
      hari: "Jumat",
      tanggal: "25",
      bulan: "Desember",
      tahun: "2026",
      pukul: "09:45",
    });
  });
});
