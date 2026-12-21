const nomorUrutDariSuratJalan = (nomorSuratJalan, suratJalanId) => {
  const bagian = String(nomorSuratJalan || "")
    .trim()
    .split("/")
    .map((item) => item.trim())
    .filter(Boolean);
  const kepala = bagian[0] || "";
  const urut = kepala.match(/(\d{3})$/)?.[1];

  if (urut) {
    return {
      urut,
      bulan: bagian.length >= 2 ? bagian[bagian.length - 2] : "",
      tahun: bagian[bagian.length - 1] || "",
    };
  }

  if (!Number.isInteger(Number(suratJalanId)) || Number(suratJalanId) <= 0) {
    return null;
  }

  return {
    urut: String(suratJalanId).padStart(3, "0"),
    bulan: "",
    tahun: "",
  };
};

module.exports = { nomorUrutDariSuratJalan };
