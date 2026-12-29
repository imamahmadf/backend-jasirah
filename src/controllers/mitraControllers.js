const {
  mitra,
  transportir,
  supir,
  daftarUnitKerja,
  pegawai,
  jenisTransportir,
  jenisMitra,
  satuanVolume,
  suratJalan,
  userKPBPN,
} = require("../models");

const { Op } = require("sequelize");
const { notifyDashboardChange } = require("../services/dashboardKPBPNService");

const parseDecimalInput = (value) => {
  if (value === undefined || value === null || value === "") return null;
  const normalized = String(value).trim().replace(",", ".");
  const num = parseFloat(normalized);
  return Number.isNaN(num) ? null : num;
};

module.exports = {
  getMitra: async (req, res) => {
    try {
      const resultMitra = await mitra.findAll({
        include: [{ model: jenisMitra }],
        order: [["nama", "ASC"]],
      });
      const resultSupir = await supir.findAll({
        order: [["nama", "ASC"]],
      });
      const resultTransportir = await transportir.findAll({
        include: [{ model: jenisTransportir }, { model: satuanVolume }],
      });
      const resultJenisTransportir = await jenisTransportir.findAll({});
      const resultJenisMitra = await jenisMitra.findAll({});
      const resultSatuanVolume = await satuanVolume.findAll({});
      return res.status(200).json({
        resultMitra,
        resultSupir,
        resultTransportir,
        resultJenisTransportir,
        resultJenisMitra,
        resultSatuanVolume,
      });
    } catch (err) {
      console.log(err);
      res.status(500).json({ error: err.message });
    }
  },

  addMitra: async (req, res) => {
    try {
      const {
        nama,
        alamat,
        npwp,
        kontak,
        penanggungJawab,
        kode,
        jenisMitraId,
      } = req.body;
      const filePath = "mitra";
      let logo = null;
      if (req.file) {
        logo = `/${filePath}/${req.file.filename}`;
      }

      const result = await mitra.create({
        nama,
        alamat,
        npwp,
        kontak,
        penanggungJawab,
        kode,
        logo,
        jenisMitraId: jenisMitraId ? parseInt(jenisMitraId) : null,
        nomorUrut: 0,
        nomorUrutSuratJalan: 0,
        nomorUrutKonfirmasi: 0,
      });

      const io = req.app.get("socketio");
      await notifyDashboardChange(io, {
        type: "mitra:created",
        title: "Mitra Baru",
        description: `Mitra ${nama} ditambahkan`,
        entity: "mitra",
        entityId: result.id,
      });

      return res.status(200).json({ result });
    } catch (err) {
      console.log(err);
      res.status(500).json({ error: err.message });
    }
  },

  addTransportir: async (req, res) => {
    try {
      const {
        plat,
        kapasitas,
        jenisTransportirId,
        satuanVolumeId,
        panjang,
        lebar,
        tinggi,
        factorTank,
        prioritas,
      } = req.body;
      const filePath = "transportir";
      let foto = null;
      if (req.file) {
        const { filename } = req.file;
        foto = `/${filePath}/${filename}`;
      }

      const result = await transportir.create({
        plat,
        foto,
        jenisTransportirId,
        satuanVolumeId: satuanVolumeId ? parseInt(satuanVolumeId) : null,
        kapasitas: parseInt(kapasitas),
        panjang: parseDecimalInput(panjang),
        lebar: parseDecimalInput(lebar),
        tinggi: parseDecimalInput(tinggi),
        factorTank: parseDecimalInput(factorTank),
        prioritas: Number(prioritas) === 1 ? 1 : 0,
      });

      const io = req.app.get("socketio");
      await notifyDashboardChange(io, {
        type: "transportir:created",
        title: "Transportir Baru",
        description: `Kendaraan ${plat} ditambahkan`,
        entity: "transportir",
        entityId: result.id,
      });

      return res.status(200).json({ result });
    } catch (err) {
      console.log(err);
      res.status(500).json({ error: err.message });
    }
  },

  addSupir: async (req, res) => {
    try {
      const { nama, nik, prioritas } = req.body;
      const filePath = "supir";
      const { ktp: ktpFile, foto: fotoFile } = req.files || {};

      let ktp = null;
      let foto = null;

      if (ktpFile?.[0]) {
        ktp = `/${filePath}/${ktpFile[0].filename}`;
      }
      if (fotoFile?.[0]) {
        foto = `/${filePath}/${fotoFile[0].filename}`;
      }

      const result = await supir.create({
        nama,
        nik,
        ktp,
        foto,
        prioritas: Number(prioritas) === 1 ? 1 : 0,
      });

      const io = req.app.get("socketio");
      await notifyDashboardChange(io, {
        type: "supir:created",
        title: "Supir Baru",
        description: `Supir ${nama} ditambahkan`,
        entity: "supir",
        entityId: result.id,
      });

      return res.status(200).json({ result });
    } catch (err) {
      console.log(err);
      res.status(500).json({ error: err.message });
    }
  },

  editMitra: async (req, res) => {
    try {
      const { id } = req.params;
      const {
        nama,
        alamat,
        npwp,
        kontak,
        penanggungJawab,
        kode,
        jenisMitraId,
      } = req.body;

      const existing = await mitra.findByPk(id);
      if (!existing) {
        return res.status(404).json({ error: "Mitra tidak ditemukan" });
      }

      const filePath = "mitra";
      let logo = existing.logo;
      if (req.file) {
        logo = `/${filePath}/${req.file.filename}`;
      }

      await mitra.update(
        {
          nama,
          alamat,
          npwp,
          kontak,
          penanggungJawab,
          kode,
          logo,
          jenisMitraId: jenisMitraId ? parseInt(jenisMitraId) : null,
        },
        { where: { id } },
      );

      const result = await mitra.findByPk(id, {
        include: [{ model: jenisMitra }],
      });

      const io = req.app.get("socketio");
      await notifyDashboardChange(io, {
        type: "mitra:updated",
        title: "Mitra Diperbarui",
        description: `Data mitra ${nama} diperbarui`,
        entity: "mitra",
        entityId: result.id,
      });

      return res.status(200).json({ result });
    } catch (err) {
      console.log(err);
      res.status(500).json({ error: err.message });
    }
  },

  deleteMitra: async (req, res) => {
    try {
      const { id } = req.params;
      const existing = await mitra.findByPk(id);
      if (!existing) {
        return res.status(404).json({ error: "Mitra tidak ditemukan" });
      }

      const [suratCount, userCount] = await Promise.all([
        suratJalan.count({ where: { mitraId: id } }),
        userKPBPN.count({ where: { mitraId: id } }),
      ]);

      if (suratCount > 0) {
        return res.status(400).json({
          error: "Mitra masih digunakan pada surat jalan dan tidak dapat dihapus.",
        });
      }
      if (userCount > 0) {
        return res.status(400).json({
          error: "Mitra masih terhubung ke akun pengguna dan tidak dapat dihapus.",
        });
      }

      await mitra.destroy({ where: { id } });

      const io = req.app.get("socketio");
      await notifyDashboardChange(io, {
        type: "mitra:deleted",
        title: "Mitra Dihapus",
        description: `Mitra ${existing.nama} dihapus`,
        entity: "mitra",
        entityId: existing.id,
      });

      return res.status(200).json({ message: "Mitra berhasil dihapus" });
    } catch (err) {
      console.log(err);
      res.status(500).json({ error: err.message });
    }
  },

  editTransportir: async (req, res) => {
    try {
      const { id } = req.params;
      const {
        plat,
        kapasitas,
        jenisTransportirId,
        satuanVolumeId,
        panjang,
        lebar,
        tinggi,
        factorTank,
        prioritas,
      } = req.body;

      const existing = await transportir.findByPk(id);
      if (!existing) {
        return res.status(404).json({ error: "Transportir tidak ditemukan" });
      }

      const filePath = "transportir";
      let foto = existing.foto;
      if (req.file) {
        foto = `/${filePath}/${req.file.filename}`;
      }

      await transportir.update(
        {
          plat,
          foto,
          jenisTransportirId,
          satuanVolumeId: satuanVolumeId ? parseInt(satuanVolumeId) : null,
          kapasitas: parseInt(kapasitas),
          panjang: parseDecimalInput(panjang),
          lebar: parseDecimalInput(lebar),
          tinggi: parseDecimalInput(tinggi),
          factorTank: parseDecimalInput(factorTank),
          prioritas: Number(prioritas) === 1 ? 1 : 0,
        },
        { where: { id } },
      );

      const result = await transportir.findByPk(id, {
        include: [{ model: jenisTransportir }, { model: satuanVolume }],
      });

      const io = req.app.get("socketio");
      await notifyDashboardChange(io, {
        type: "transportir:updated",
        title: "Transportir Diperbarui",
        description: `Kendaraan ${plat} diperbarui`,
        entity: "transportir",
        entityId: result.id,
      });

      return res.status(200).json({ result });
    } catch (err) {
      console.log(err);
      res.status(500).json({ error: err.message });
    }
  },

  deleteTransportir: async (req, res) => {
    try {
      const { id } = req.params;
      const existing = await transportir.findByPk(id);
      if (!existing) {
        return res.status(404).json({ error: "Transportir tidak ditemukan" });
      }

      const suratCount = await suratJalan.count({ where: { transportirId: id } });
      if (suratCount > 0) {
        return res.status(400).json({
          error:
            "Transportir masih digunakan pada surat jalan dan tidak dapat dihapus.",
        });
      }

      await transportir.destroy({ where: { id } });

      const io = req.app.get("socketio");
      await notifyDashboardChange(io, {
        type: "transportir:deleted",
        title: "Transportir Dihapus",
        description: `Kendaraan ${existing.plat} dihapus`,
        entity: "transportir",
        entityId: existing.id,
      });

      return res.status(200).json({ message: "Transportir berhasil dihapus" });
    } catch (err) {
      console.log(err);
      res.status(500).json({ error: err.message });
    }
  },

  editSupir: async (req, res) => {
    try {
      const { id } = req.params;
      const { nama, nik, prioritas } = req.body;

      const existing = await supir.findByPk(id);
      if (!existing) {
        return res.status(404).json({ error: "Supir tidak ditemukan" });
      }

      const filePath = "supir";
      const { ktp: ktpFile, foto: fotoFile } = req.files || {};

      let ktp = existing.ktp;
      let foto = existing.foto;

      if (ktpFile?.[0]) {
        ktp = `/${filePath}/${ktpFile[0].filename}`;
      }
      if (fotoFile?.[0]) {
        foto = `/${filePath}/${fotoFile[0].filename}`;
      }

      await supir.update(
        {
          nama,
          nik,
          ktp,
          foto,
          prioritas: Number(prioritas) === 1 ? 1 : 0,
        },
        { where: { id } },
      );

      const result = await supir.findByPk(id);

      const io = req.app.get("socketio");
      await notifyDashboardChange(io, {
        type: "supir:updated",
        title: "Supir Diperbarui",
        description: `Data supir ${nama} diperbarui`,
        entity: "supir",
        entityId: result.id,
      });

      return res.status(200).json({ result });
    } catch (err) {
      console.log(err);
      res.status(500).json({ error: err.message });
    }
  },

  deleteSupir: async (req, res) => {
    try {
      const { id } = req.params;
      const existing = await supir.findByPk(id);
      if (!existing) {
        return res.status(404).json({ error: "Supir tidak ditemukan" });
      }

      const suratCount = await suratJalan.count({ where: { supirId: id } });
      if (suratCount > 0) {
        return res.status(400).json({
          error: "Supir masih digunakan pada surat jalan dan tidak dapat dihapus.",
        });
      }

      await supir.destroy({ where: { id } });

      const io = req.app.get("socketio");
      await notifyDashboardChange(io, {
        type: "supir:deleted",
        title: "Supir Dihapus",
        description: `Supir ${existing.nama} dihapus`,
        entity: "supir",
        entityId: existing.id,
      });

      return res.status(200).json({ message: "Supir berhasil dihapus" });
    } catch (err) {
      console.log(err);
      res.status(500).json({ error: err.message });
    }
  },
};
