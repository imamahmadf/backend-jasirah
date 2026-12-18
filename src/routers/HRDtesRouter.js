const express = require("express");
const { HRDtesControllers } = require("../controllers");
const {
  authenticateUser,
  authorizeKpbpnRoles,
} = require("../lib/auth");

const routers = express.Router();

const manageTests = [
  authenticateUser,
  authorizeKpbpnRoles([1, 2, 8]),
];

routers.get("/get/sesi", authenticateUser, HRDtesControllers.getSesiTes);
routers.get(
  "/get/sesi/:sesiTesId",
  authenticateUser,
  HRDtesControllers.getDetailSesiTes,
);
routers.post("/sesi", ...manageTests, HRDtesControllers.createSesiTes);
routers.put("/sesi/:sesiTesId", ...manageTests, HRDtesControllers.updateSesiTes);
routers.delete(
  "/sesi/:sesiTesId",
  ...manageTests,
  HRDtesControllers.deleteSesiTes,
);

routers.get(
  "/get/pertanyaan/:sesiTesId",
  authenticateUser,
  HRDtesControllers.getPertanyaan,
);
routers.post(
  "/sesi/:sesiTesId/pertanyaan",
  ...manageTests,
  HRDtesControllers.createPertanyaan,
);
routers.put(
  "/pertanyaan/:pertanyaanId",
  ...manageTests,
  HRDtesControllers.updatePertanyaan,
);
routers.delete(
  "/pertanyaan/:pertanyaanId",
  ...manageTests,
  HRDtesControllers.deletePertanyaan,
);

routers.post(
  "/sesi/:sesiTesId/mulai",
  authenticateUser,
  HRDtesControllers.mulaiPercobaan,
);
routers.post(
  "/percobaan/:percobaanId/selesai",
  authenticateUser,
  HRDtesControllers.selesaiPercobaan,
);
routers.get(
  "/percobaan/riwayat",
  authenticateUser,
  HRDtesControllers.getRiwayatPercobaan,
);
routers.get(
  "/percobaan/:percobaanId",
  authenticateUser,
  HRDtesControllers.getHasilPercobaan,
);
routers.get(
  "/sesi/:sesiTesId/hasil",
  ...manageTests,
  HRDtesControllers.getHasilSesiTes,
);

module.exports = routers;
