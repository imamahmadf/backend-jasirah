const { nomorUrutDariSuratJalan } = require("../nomorBeritaAcara");

describe("nomorUrutDariSuratJalan", () => {
  it("keeps the sequence and date from the standard surat jalan number", () => {
    expect(nomorUrutDariSuratJalan("ASL123/IV/2026", 42)).toEqual({
      urut: "123",
      bulan: "IV",
      tahun: "2026",
    });
  });

  it("keeps the full numeric sequence from a KPBPN surat jalan number", () => {
    expect(
      nomorUrutDariSuratJalan("10006/KPBPN-SEN/LOG/XII/2026", 42),
    ).toEqual({
      urut: "10006",
      bulan: "XII",
      tahun: "2026",
    });
  });

  it("uses the immutable surat jalan ID when its number was edited", () => {
    expect(nomorUrutDariSuratJalan("Nomor revisi", 42)).toEqual({
      urut: "042",
      bulan: "",
      tahun: "",
    });
  });

  it("returns null when neither the number nor ID provides a sequence", () => {
    expect(nomorUrutDariSuratJalan("Nomor revisi", null)).toBeNull();
  });
});
