const express = require("express");
const { pengirimanControllers } = require("../controllers");
const fileUploader = require("../middleware/uploader");

const routers = express.Router();

routers.get("/public/:kode", pengirimanControllers.getSuratJalanByVerifikasi);
routers.get("/get", pengirimanControllers.getSuratJalan);
routers.get(
  "/get/kendaraan-operasional",
  pengirimanControllers.getKendaraanOperasional,
);
routers.get(
  "/get/daftar-konfirmasi",
  pengirimanControllers.getDaftarKonfirmasiPenerimaan,
);
routers.get(
  "/get/konfirmasi/:suratJalanId",
  pengirimanControllers.getKonfirmasiBySuratJalan,
);
routers.get("/get/uji-lab-mobil", pengirimanControllers.getUjiLabMobil);
routers.get("/get/seed", pengirimanControllers.getSeed);
routers.get("/get/cetak/:id", pengirimanControllers.cetakSuratJalan);
routers.get(
  "/get/cetak-konfirmasi/:id",
  pengirimanControllers.cetakBeritaAcaraPengukuran,
);
routers.post("/post", pengirimanControllers.addSuratJalan);
routers.post("/edit/:id", pengirimanControllers.editSuratJalan);
routers.post("/delete/:id", pengirimanControllers.deleteSuratJalan);
const konfirmasiFotoUploader = fileUploader({
  destinationFolder: "konfirmasi-penerimaan",
  fileType: "image",
  prefix: "FOTO-KONFIRMASI",
}).fields([
  { name: "foto", maxCount: 1 },
  { name: "fotoLab", maxCount: 1 },
]);
const ujiLabMobilFotoUploader = fileUploader({
  destinationFolder: "konfirmasi-penerimaan",
  fileType: "image",
  prefix: "FOTO-UJI-LAB-MOBIL",
  maxFiles: 3,
}).fields([
  { name: "fotoAtas", maxCount: 1 },
  { name: "fotoTengah", maxCount: 1 },
  { name: "fotoBawah", maxCount: 1 },
]);

routers.post(
  "/post/konfirmasi",
  konfirmasiFotoUploader,
  pengirimanControllers.addKonfirmasiPenerimaan,
);
routers.post(
  "/edit/konfirmasi/:id",
  konfirmasiFotoUploader,
  pengirimanControllers.editKonfirmasiPenerimaan,
);
routers.post(
  "/post/konfirmasi-kualitas/:id",
  ujiLabMobilFotoUploader,
  pengirimanControllers.saveKonfirmasiKualitas,
);
routers.post(
  "/edit/konfirmasi-kualitas/:id",
  ujiLabMobilFotoUploader,
  pengirimanControllers.updateKonfirmasiKualitas,
);
routers.post(
  "/delete/konfirmasi-kualitas/:id",
  pengirimanControllers.deleteKonfirmasiKualitas,
);
routers.post(
  "/delete/konfirmasi/:id",
  pengirimanControllers.deleteKonfirmasiPenerimaan,
);
routers.get(
  "/get/produksi-sumur/:suratJalanId",
  pengirimanControllers.getProduksiSumurBySuratJalan,
);
routers.post("/post/produksi-sumur", pengirimanControllers.saveProduksiSumur);
routers.post(
  "/delete/produksi-sumur/:suratJalanId",
  pengirimanControllers.hapusProduksiSumur,
);
routers.post("/verifikasi/:id", pengirimanControllers.verifikasiSuratJalan);
routers.post("/treatment/:id", pengirimanControllers.ubahStatusTreatment);
routers.post("/batal/:id", pengirimanControllers.batalSuratJalan);
routers.get("/admin/stats", pengirimanControllers.getAdminDataStats);
routers.post(
  "/admin/delete-all-surat-jalan",
  pengirimanControllers.deleteAllSuratJalan,
);
routers.post(
  "/admin/delete-all-pengisian-tanki",
  pengirimanControllers.deleteAllPengisianTanki,
);
routers.post(
  "/admin/delete-all-uji-lab",
  pengirimanControllers.deleteAllUjiLabK3S,
);
routers.get(
  "/detail-surat-jalan/:id",
  pengirimanControllers.getDetailSuratJalan,
);

module.exports = routers;
