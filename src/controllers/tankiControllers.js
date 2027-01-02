const {
  pengisianTanki,
  stockOpnameTanki,
  suratJalan,
  mitra,
  supir,
  transportir,
  pegawai,
  tanki,
  konfirmasiPenerimaan,
  daftarUnitKerja,
  stasiunPengumpulMinyak,
  BABongkar,
  BABongkarTanki,
  ujiLabK3S,
  ujiLabMobil,
  BAK3S,
  produksiSumur,
  produksiSumurK3S,
  sumurMinyak,
  nomorSuratKPBPN,
  jenisMitra,
  satuanVolume,
  userKPBPN,
  statusSuratJalan,
  sequelize,
} = require("../models");

const { Op } = require("sequelize");
const {
  sumurIdsUntukPeriodeMitra,
  muatRiwayatSumur,
  tempelMitraDariEntri,
} = require("../lib/riwayatMitraSumur");
const jwt = require("jsonwebtoken");
const PizZip = require("pizzip");
const fs = require("fs");
const path = require("path");
const Docxtemplater = require("docxtemplater");
const { formatTanggal, getRomanMonth } = require("../lib/perjalananHelpers");
const { getActiveTemplateFilePath } = require("../utils/templateKPBPN");
const { convertDocxToPdf } = require("../utils/docxToPdf");

const HARI_BAST = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
];
const BULAN_BAST = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const normalizeJam = (value) => {
  if (value === undefined || value === null || value === "") return null;
  const match = String(value)
    .trim()
    .match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  const second = Number(match[3] || 0);
  if (hour > 23 || minute > 59 || second > 59) return null;
  return [
    String(hour).padStart(2, "0"),
    String(minute).padStart(2, "0"),
    String(second).padStart(2, "0"),
  ].join(":");
};

const formatJamDokumen = (jam) => {
  const normalized = normalizeJam(jam);
  if (!normalized) return null;
  const [hour, minute] = normalized.split(":");
  const date = new Date(2000, 0, 1, Number(hour), Number(minute), 0);
  return date.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
};

const { notifyDashboardChange } = require("../services/dashboardKPBPNService");

const resolveUserKPBPNId = (req) => {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    try {
      const decoded = jwt.verify(
        authHeader.split(" ")[1],
        process.env.JWT_SECRET || "SECRET_KEY",
      );
      if (decoded?.id && Array.isArray(decoded.roleIds)) {
        return decoded.id;
      }
    } catch (_) {
      // Token tidak valid; fallback ke body
    }
  }

  const fromBody = parseInt(req.body?.userKPBPNId, 10);
  return Number.isInteger(fromBody) ? fromBody : null;
};

const getUserKPBPNInclude = (as) => ({
  model: userKPBPN,
  ...(as ? { as } : {}),
  attributes: ["id", "nama", "namaPengguna", "profilePic"],
});

const userNamaInclude = (as) => ({
  model: userKPBPN,
  ...(as ? { as } : {}),
  attributes: ["id", "nama"],
});

const pengisianIncludeForBA = [
  { model: tanki },
  {
    model: konfirmasiPenerimaan,
    through: { attributes: [] },
    include: [
      {
        model: suratJalan,
        include: [{ model: transportir }, { model: supir }],
      },
    ],
  },
];

const baBongkarPengisianInclude = [
  { model: tanki },
  { model: satuanVolume },
  {
    model: konfirmasiPenerimaan,
    through: { attributes: [] },
    include: [
      {
        model: suratJalan,
        include: [{ model: mitra }, { model: supir }, { model: transportir }],
      },
      { model: pegawai },
    ],
  },
];

const parseKonfirmasiIds = (ids) => [
  ...new Set(
    (Array.isArray(ids) ? ids : [])
      .map((id) => parseInt(id, 10))
      .filter((id) => Number.isInteger(id) && id > 0),
  ),
];

const formatNilaiKonfirmasi = (list, field) => {
  const seen = new Set();
  const values = [];
  for (const item of list || []) {
    const raw = item?.[field];
    if (raw === null || raw === undefined || raw === "") continue;
    const key = String(raw);
    if (seen.has(key)) continue;
    seen.add(key);
    const angka = Number(raw);
    values.push(
      Number.isNaN(angka)
        ? String(raw)
        : new Intl.NumberFormat("id-ID", {
            maximumFractionDigits: 3,
            minimumFractionDigits: 0,
          }).format(angka),
    );
  }
  return values.length ? values.join(", ") : null;
};

const httpError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const buildNomorBAST = ({ template, nomorUrut, tanggal, kpPertama }) => {
  const mitraData = kpPertama?.suratJalan?.mitra;
  if (!mitraData?.jenisMitra?.kode || !mitraData.kode) {
    throw httpError(
      400,
      "Kode jenis mitra atau kode mitra tidak ditemukan",
    );
  }

  const tanggalNomor =
    tanggal ||
    kpPertama?.tanggal ||
    kpPertama?.suratJalan?.tanggal ||
    new Date();
  const kodeMitra = `${mitraData.jenisMitra.kode}-${mitraData.kode}`;

  return template
    .replace("NOMOR", String(nomorUrut))
    .replace("BULAN", getRomanMonth(new Date(tanggalNomor)))
    .replace("TAHUN", "2026")
    .replace("KODE", kodeMitra);
};

const generateNomorBAST = async ({
  pengisianId,
  tanggal,
  konfirmasiList,
  transaction,
}) => {
  const kpPertama = konfirmasiList?.[0];
  const mitraData = kpPertama?.suratJalan?.mitra;

  if (!mitraData?.id) {
    throw httpError(
      400,
      "Data mitra tidak ditemukan untuk generate nomor BAST",
    );
  }
  const dbNoBAST = await nomorSuratKPBPN.findOne({
    where: { id: 2 },
    transaction,
  });

  if (!dbNoBAST?.nomor) {
    throw httpError(500, "Template nomor surat BAST tidak ditemukan");
  }

  const lockedMitra = await mitra.findByPk(mitraData.id, {
    transaction,
    lock: transaction.LOCK.UPDATE,
  });

  if (!lockedMitra) {
    throw httpError(
      400,
      "Data mitra tidak ditemukan untuk generate nomor BAST",
    );
  }

  const nomorUrut = (parseInt(lockedMitra.nomorUrut, 10) || 0) + 1;
  const nomorBAST = buildNomorBAST({
    template: dbNoBAST.nomor,
    nomorUrut,
    tanggal,
    kpPertama,
  });

  await lockedMitra.update({ nomorUrut }, { transaction });
  await pengisianTanki.update(
    { nomorSurat: nomorBAST },
    { where: { id: pengisianId }, transaction },
  );

  return nomorBAST;
};

const pad2 = (n) => String(n).padStart(2, "0");

const formatLocalSqlDateTime = (date) =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(
    date.getHours(),
  )}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;

const getLocalStartOfDaysAgo = (daysAgo) => {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - daysAgo);
  return formatLocalSqlDateTime(start);
};

const isAvailableKonfirmasiQuery = (value) => {
  const normalized = String(value || "").toLowerCase();
  return normalized === "1" || normalized === "true";
};

const parseDecimalInput = (value) => {
  if (value === undefined || value === null || value === "") return null;
  const normalized = String(value).trim().replace(",", ".");
  const num = parseFloat(normalized);
  return Number.isNaN(num) ? null : num;
};

const deletePublicFile = (relativePath) => {
  if (!relativePath) return;
  const fullPath = path.join(
    __dirname,
    "../public",
    String(relativePath).replace(/^\//, ""),
  );
  if (fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
  }
};

const parseBak3sTanggal = (value) => {
  if (value === null || value === undefined || String(value).trim() === "") {
    return null;
  }
  const text = String(value).trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (match) return `${match[1]}-${match[2]}-${match[3]}`;
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
};

const parseBak3sPayload = (body) => {
  const api = parseDecimalInput(body.api);
  const BSNW = parseDecimalInput(body.BSNW);
  const produksi = parseDecimalInput(body.produksi);
  const sg = parseDecimalInput(body.sg);
  const air = parseDecimalInput(body.air);
  const tanggal = parseBak3sTanggal(body.tanggal);

  if (
    !tanggal ||
    api === null ||
    BSNW === null ||
    produksi === null ||
    sg === null
  ) {
    return {
      error: "Tanggal, API, BSNW, produksi, dan SG wajib diisi",
    };
  }

  return { tanggal, api, BSNW, produksi, sg, air };
};

const getLatestUjiLabForTanki = async (tangkiId, transaction) => {
  return ujiLabK3S.findOne({
    where: { tangkiId },
    include: [{ model: tanki, attributes: ["id", "kode"] }],
    order: [
      ["createdAt", "DESC"],
      ["id", "DESC"],
    ],
    transaction,
  });
};

const assertTankiSiapBABongkar = async (tangkiIds, transaction) => {
  const uniqueIds = [...new Set(tangkiIds.filter(Boolean))];
  const ujiLabs = [];

  for (const tangkiId of uniqueIds) {
    const latest = await getLatestUjiLabForTanki(tangkiId, transaction);
    const tank = latest?.tanki || (await tanki.findByPk(tangkiId, { transaction }));
    const kode = tank?.kode || `#${tangkiId}`;

    if (!latest) {
      throw new Error(
        `Tanki ${kode} belum memiliki uji lab K3S. Lakukan uji lab terlebih dahulu`,
      );
    }

    if (latest.BABongkarId) {
      throw new Error(
        `Tanki ${kode} perlu uji lab K3S baru sebelum membuat BA Bongkar`,
      );
    }

    if (latest.kualitas !== "ONSPEC") {
      throw new Error(
        `Tanki ${kode} hasil uji lab OFFSPEC. Lakukan pencampuran bahan kimia lalu uji ulang`,
      );
    }

    ujiLabs.push(latest);
  }

  return ujiLabs;
};

const buildBABongkarWhere = async ({ startDate, endDate, tangkiId, baId }) => {
  const whereCondition = {};

  if (baId) {
    whereCondition.id = parseInt(baId, 10);
  }

  if (startDate || endDate) {
    whereCondition.tanggal = {};
    if (startDate) {
      whereCondition.tanggal[Op.gte] = new Date(startDate);
    }
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      whereCondition.tanggal[Op.lte] = end;
    }
  }

  if (tangkiId) {
    const parsedTangkiId = parseInt(tangkiId, 10);
    const pengisianWithBA = await pengisianTanki.findAll({
      where: {
        tangkiId: parsedTangkiId,
        BABongkarId: { [Op.ne]: null },
      },
      attributes: ["BABongkarId"],
      group: ["BABongkarId"],
      raw: true,
    });

    const baIds = pengisianWithBA
      .map((item) => item.BABongkarId)
      .filter(Boolean);

    if (!baIds.length) {
      return { whereCondition: { id: -1 }, emptyResult: true };
    }

    if (whereCondition.id) {
      if (!baIds.includes(whereCondition.id)) {
        return { whereCondition: { id: -1 }, emptyResult: true };
      }
    } else {
      whereCondition.id = { [Op.in]: baIds };
    }
  }

  return { whereCondition, emptyResult: false };
};

const parseUkuranBA = (ukuranCairan, ukuranAir) => {
  const parsedUkuranCairan = parseDecimalInput(ukuranCairan);
  const parsedUkuranAir = parseDecimalInput(ukuranAir);
  const uMin =
    parsedUkuranCairan !== null &&
    parsedUkuranAir !== null &&
    !Number.isNaN(parsedUkuranCairan) &&
    !Number.isNaN(parsedUkuranAir)
      ? parsedUkuranCairan - parsedUkuranAir
      : null;

  return { parsedUkuranCairan, parsedUkuranAir, uMin };
};

const LITER_PER_BARREL = 158.987;
const LITER_PER_DRUM = 200;
const SUMBER_SATUAN_DEFAULT = "drum";

const convertVolumeToBarrel = (volume, satuanName) => {
  const value = Number(volume);
  if (Number.isNaN(value)) return 0;

  const satuan = String(satuanName || "barrel").trim().toLowerCase();

  if (satuan === "barrel") return value;
  if (satuan === "liter") return value / LITER_PER_BARREL;
  if (satuan === "drum") return (value * LITER_PER_DRUM) / LITER_PER_BARREL;

  return value;
};

const convertVolumeFromBarrel = (volumeBarrel, satuanName) => {
  const value = Number(volumeBarrel);
  if (Number.isNaN(value)) return 0;

  const satuan = String(satuanName || "barrel").trim().toLowerCase();

  if (satuan === "liter") return value * LITER_PER_BARREL;
  if (satuan === "drum") return (value * LITER_PER_BARREL) / LITER_PER_DRUM;
  return value;
};

const roundVolumeNumber = (value, maxDecimals = 3) => {
  const num = Number(value);
  if (Number.isNaN(num)) return 0;
  const factor = 10 ** maxDecimals;
  return Math.round((num + Number.EPSILON) * factor) / factor;
};

const parseProduksiNumber = (value) => {
  if (value === null || value === undefined || value === "") return 0;
  const num = Number(String(value).trim().replace(",", "."));
  if (Number.isNaN(num) || num <= 0) return 0;
  return roundVolumeNumber(num, 3);
};

const collectSuratJalanIdsFromBA = (ba) => {
  const ids = new Set();

  for (const pt of ba?.pengisianTankis || []) {
    for (const kp of pt.konfirmasiPenerimaans || []) {
      const sjId = kp.suratJalan?.id || kp.suratJalanId;
      if (sjId) ids.add(Number(sjId));
    }
  }

  return Array.from(ids).filter((id) => Number.isInteger(id) && id > 0);
};

const pickDominantSatuanVolumeId = (records) => {
  const counts = new Map();

  for (const rec of records || []) {
    if (!rec.satuanVolumeId) continue;
    counts.set(
      rec.satuanVolumeId,
      (counts.get(rec.satuanVolumeId) || 0) + 1,
    );
  }

  let dominant = null;
  let maxCount = 0;
  for (const [id, count] of counts.entries()) {
    if (count > maxCount) {
      maxCount = count;
      dominant = id;
    }
  }

  return dominant;
};

const collectDefaultProduksiFromSumber = (records, targetSatuanName) => {
  const barrelBySumur = new Map();
  const satuanTujuan = targetSatuanName || SUMBER_SATUAN_DEFAULT;

  for (const rec of records || []) {
    const sumurId = rec.sumurMinyakId;
    if (!sumurId) continue;

    const satuanAsal = rec.satuanVolume?.satuan || SUMBER_SATUAN_DEFAULT;
    const barrel = convertVolumeToBarrel(rec.produksi, satuanAsal);
    barrelBySumur.set(sumurId, (barrelBySumur.get(sumurId) || 0) + barrel);
  }

  return Array.from(barrelBySumur.entries())
    .map(([sumurMinyakId, barrel]) => ({
      sumurMinyakId,
      produksi: parseProduksiNumber(
        convertVolumeFromBarrel(barrel, satuanTujuan),
      ),
    }))
    .filter((item) => item.produksi > 0);
};

const bak3sPengisianInclude = [
  { model: satuanVolume, attributes: ["id", "satuan"] },
  {
    model: konfirmasiPenerimaan,
    attributes: ["id", "suratJalanId"],
    through: { attributes: [] },
    include: [
      {
        model: suratJalan,
        attributes: ["id", "mitraId", "satuanVolumeId", "volume", "tanggal"],
        include: [
          { model: mitra, attributes: ["id", "nama"] },
          { model: satuanVolume, attributes: ["id", "satuan"] },
        ],
      },
    ],
  },
];

const bak3sDetailPengisianInclude = [
  { model: tanki, attributes: ["id", "kode", "factorTank"] },
  { model: satuanVolume, attributes: ["id", "satuan"] },
  {
    model: konfirmasiPenerimaan,
    attributes: [
      "id",
      "nomor",
      "suratJalanId",
      "tanggal",
      "jamKedatangan",
      "volume",
      "tinggiCairan",
      "volumeAir",
      "volumeAkhir",
      "SG",
      "satuanVolumeId",
      "catatan",
      "api",
      "BSNW",
    ],
    through: { attributes: [] },
    include: [
      {
        model: ujiLabMobil,
        as: "ujiLabMobils",
        attributes: [
          "id",
          "hasilAtas",
          "hasilTengah",
          "hasilBawah",
          "sg",
          "api",
          "createdAt",
          "konfirmasiPenerimaanId",
        ],
      },
      userNamaInclude("userPK"),
      userNamaInclude("userLab"),
      { model: satuanVolume, attributes: ["id", "satuan"] },
      {
        model: suratJalan,
        attributes: [
          "id",
          "nomor",
          "tanggal",
          "volume",
          "mitraId",
          "satuanVolumeId",
        ],
        include: [
          { model: mitra, attributes: ["id", "nama"] },
          { model: satuanVolume, attributes: ["id", "satuan"] },
          { model: transportir, attributes: ["id", "plat"] },
          { model: supir, attributes: ["id", "nama"] },
          { model: statusSuratJalan, attributes: ["id", "status"] },
        ],
      },
    ],
  },
];

const entriMitraDariBA = (ba) => {
  const entri = [];
  const seen = new Set();

  for (const pt of ba?.pengisianTankis || []) {
    for (const kp of pt.konfirmasiPenerimaans || []) {
      const sj = kp.suratJalan;
      const mitraId = sj?.mitra?.id || sj?.mitraId;
      if (!mitraId) continue;
      const tanggal = sj?.tanggal || pt.tanggal || ba?.tanggal || null;
      const key = `${mitraId}|${tanggal || ""}`;
      if (seen.has(key)) continue;
      seen.add(key);
      entri.push({ mitraId, tanggal });
    }
  }

  return entri;
};

const opsiRiwayatDariEntri = (entri) => {
  const times = (entri || [])
    .map((item) => new Date(item?.tanggal).getTime())
    .filter((time) => Number.isFinite(time));
  if (!times.length) return undefined;

  return {
    dari: new Date(Math.min(...times)),
    sampai: new Date(Math.max(...times)),
  };
};

const collectRelatedMitraFromBA = (ba) => {
  const mitraMap = new Map();
  let defaultSatuanVolumeId = null;
  let defaultSatuanName = null;

  for (const pt of ba?.pengisianTankis || []) {
    if (!defaultSatuanVolumeId && pt.satuanVolumeId) {
      defaultSatuanVolumeId = pt.satuanVolumeId;
      defaultSatuanName = pt.satuanVolume?.satuan || null;
    }

    for (const kp of pt.konfirmasiPenerimaans || []) {
      const sj = kp.suratJalan;
      if (sj?.mitra?.id && !mitraMap.has(sj.mitra.id)) {
        mitraMap.set(sj.mitra.id, {
          id: sj.mitra.id,
          nama: sj.mitra.nama,
        });
      } else if (sj?.mitraId && !mitraMap.has(sj.mitraId)) {
        mitraMap.set(sj.mitraId, { id: sj.mitraId, nama: null });
      }

      if (!defaultSatuanVolumeId && sj?.satuanVolumeId) {
        defaultSatuanVolumeId = sj.satuanVolumeId;
        defaultSatuanName = sj.satuanVolume?.satuan || null;
      }
    }
  }

  return {
    relatedMitra: Array.from(mitraMap.values()),
    relatedMitraIds: Array.from(mitraMap.keys()),
    defaultSatuanVolumeId,
    defaultSatuanName,
  };
};

const loadBAK3SForProduksi = async (BAK3SId) => {
  return BAK3S.findByPk(BAK3SId, {
    attributes: ["id", "BABongkarId", "tanggal", "produksi"],
    include: [
      {
        model: BABongkar,
        attributes: ["id", "tanggal"],
        include: [
          {
            model: pengisianTanki,
            attributes: ["id", "BABongkarId", "tanggal", "satuanVolumeId"],
            include: bak3sPengisianInclude,
          },
        ],
      },
    ],
  });
};

const roundBarrelVolume = (value) =>
  Math.round((Number(value) + Number.EPSILON) * 1000) / 1000;

const buildUkuranDoc = ({ parsedUkuranCairan, parsedUkuranAir, uMin }) => ({
  uCair: parsedUkuranCairan ?? "-",
  uAir: parsedUkuranAir ?? "-",
  uMin: uMin ?? "-",
});

const parseFactorTank = (factorTank) =>
  factorTank !== null && factorTank !== undefined && factorTank !== ""
    ? parseFloat(factorTank)
    : null;

const buildFactorDocFields = (ukuranDoc, factorTank) => {
  const factor = parseFactorTank(factorTank);
  const uCairNum = typeof ukuranDoc.uCair === "number" ? ukuranDoc.uCair : null;
  const uAirNum = typeof ukuranDoc.uAir === "number" ? ukuranDoc.uAir : null;
  const uMinNum = typeof ukuranDoc.uMin === "number" ? ukuranDoc.uMin : null;

  return {
    ...ukuranDoc,
    factor: factor ?? "-",
    vCair:
      factor !== null && !Number.isNaN(factor) && uCairNum !== null
        ? factor * uCairNum
        : "-",
    vAir:
      factor !== null && !Number.isNaN(factor) && uAirNum !== null
        ? factor * uAirNum
        : "-",
    vMin:
      factor !== null && !Number.isNaN(factor) && uMinNum !== null
        ? factor * uMinNum
        : "-",
  };
};

const joinUniqueValues = (values) => {
  const seen = new Set();
  const result = [];

  for (const value of values) {
    const trimmed = String(value ?? "").trim();
    if (!trimmed || trimmed === "-" || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }

  return result.length ? result.join(", ") : "-";
};

const buildBABongkarRows = (pengisianList, ukuranLookup) => {
  const byTank = new Map();

  for (const pengisian of pengisianList) {
    const tangkiId = pengisian.tangkiId ?? pengisian.tanki?.id;
    if (!tangkiId) continue;

    if (!byTank.has(tangkiId)) {
      byTank.set(tangkiId, {
        tangkiId,
        kode: pengisian.tanki?.kode || "-",
        factorTank: pengisian.tanki?.factorTank,
        items: [],
      });
    }

    byTank.get(tangkiId).items.push(pengisian);
  }

  const rows = [];

  for (const group of byTank.values()) {
    const nopolList = [];
    const driverList = [];

    for (const pengisian of group.items) {
      for (const kp of pengisian.konfirmasiPenerimaans || []) {
        const plat = kp.suratJalan?.transportir?.plat;
        const namaSupir = kp.suratJalan?.supir?.nama;
        if (plat) nopolList.push(plat);
        if (namaSupir) driverList.push(namaSupir);
      }
    }

    const ukuranDoc =
      ukuranLookup.get(group.tangkiId) ||
      ukuranLookup.get("default") ||
      buildUkuranDoc(parseUkuranBA(null, null));
    const docFields = buildFactorDocFields(ukuranDoc, group.factorTank);

    rows.push({
      nopol: joinUniqueValues(nopolList),
      driver: joinUniqueValues(driverList),
      noTanki: group.kode,
      ...docFields,
    });
  }

  return rows.sort((a, b) =>
    String(a.noTanki).localeCompare(String(b.noTanki), "id"),
  );
};

const buildUkuranLookup = (ba, tankiDetails = []) => {
  const lookup = new Map();
  const fallback = buildUkuranDoc(
    parseUkuranBA(ba?.ukuranCairan, ba?.ukuranAir),
  );
  lookup.set("default", fallback);

  for (const detail of tankiDetails) {
    const tangkiId = detail.tangkiId;
    if (!tangkiId) continue;
    lookup.set(
      tangkiId,
      buildUkuranDoc(parseUkuranBA(detail.ukuranCairan, detail.ukuranAir)),
    );
  }

  return lookup;
};

const parseTankiBAPayload = (body) => {
  const { tanggal, ukuranCairan, ukuranAir, ids, tanki: tankiPayload } = body;

  if (Array.isArray(tankiPayload) && tankiPayload.length) {
    return tankiPayload
      .map((item) => ({
        tangkiId: parseInt(item.tangkiId, 10),
        ids: (Array.isArray(item.ids) ? item.ids : [])
          .map((id) => parseInt(id, 10))
          .filter((id) => Number.isInteger(id) && id > 0),
        ukuranCairan:
          item.ukuranCairan !== undefined && item.ukuranCairan !== ""
            ? item.ukuranCairan
            : null,
        ukuranAir:
          item.ukuranAir !== undefined && item.ukuranAir !== ""
            ? item.ukuranAir
            : null,
      }))
      .filter(
        (item) =>
          Number.isInteger(item.tangkiId) &&
          item.tangkiId > 0 &&
          item.ids.length,
      );
  }

  const pengisianIds = (Array.isArray(ids) ? ids : [])
    .map((id) => parseInt(id, 10))
    .filter((id) => Number.isInteger(id) && id > 0);

  if (!pengisianIds.length) return [];

  return [
    {
      tangkiId: null,
      ids: pengisianIds,
      ukuranCairan,
      ukuranAir,
    },
  ];
};

const resolveBABongkarGroups = (tankiGroups, pengisianList) => {
  const pengisianById = new Map(
    pengisianList.map((item) => [item.id, item]),
  );
  const resolvedGroups = [];

  for (const group of tankiGroups) {
    const items = group.ids.map((id) => pengisianById.get(id)).filter(Boolean);
    const tangkiIds = [
      ...new Set(
        items
          .map((item) => item.tangkiId ?? item.tanki?.id)
          .filter(Boolean),
      ),
    ];

    if (group.tangkiId) {
      const mismatch = items.find(
        (item) => (item.tangkiId ?? item.tanki?.id) !== group.tangkiId,
      );
      if (mismatch) {
        throw new Error(
          "Pengisian tanki tidak sesuai dengan tanki yang dipilih",
        );
      }
    }

    if (tangkiIds.length !== 1 && !group.tangkiId) {
      for (const tangkiId of tangkiIds) {
        const groupItems = items.filter(
          (item) => (item.tangkiId ?? item.tanki?.id) === tangkiId,
        );
        resolvedGroups.push({
          tangkiId,
          ids: groupItems.map((item) => item.id),
          ukuranCairan: group.ukuranCairan,
          ukuranAir: group.ukuranAir,
        });
      }
    } else {
      resolvedGroups.push({
        tangkiId: group.tangkiId || tangkiIds[0],
        ids: group.ids,
        ukuranCairan: group.ukuranCairan,
        ukuranAir: group.ukuranAir,
      });
    }
  }

  const merged = new Map();
  for (const group of resolvedGroups) {
    const current = merged.get(group.tangkiId);
    if (!current) {
      merged.set(group.tangkiId, { ...group, ids: [...group.ids] });
      continue;
    }
    current.ids = [...new Set([...current.ids, ...group.ids])];
  }

  return [...merged.values()];
};

const assertUkuranBALengkap = (resolvedGroups) => {
  const tankiTanpaUkuran = resolvedGroups.filter((group) => {
    const ukuran = parseUkuranBA(group.ukuranCairan, group.ukuranAir);
    return (
      ukuran.parsedUkuranCairan === null ||
      Number.isNaN(ukuran.parsedUkuranCairan) ||
      ukuran.parsedUkuranAir === null ||
      Number.isNaN(ukuran.parsedUkuranAir)
    );
  });

  if (tankiTanpaUkuran.length) {
    throw new Error(
      "Ukuran cairan dan ukuran air wajib diisi untuk setiap tanki",
    );
  }
};

const generateBABongkarBuffer = (tanggal, data, extras = {}) => {
  const templatePath = path.join(
    __dirname,
    "../public/BAST/BABongkar-template.docx",
  );

  if (!fs.existsSync(templatePath)) {
    throw new Error("Template BA Bongkar tidak ditemukan");
  }

  const tanggalObj = new Date(tanggal);
  const content = fs.readFileSync(templatePath, "binary");
  const zip = new PizZip(content);
  const doc = new Docxtemplater(zip, {
    paragraphLoop: true,
    linebreaks: true,
  });

  doc.render({
    hari: tanggalObj.toLocaleDateString("id-ID", { weekday: "long" }),
    tanggal: formatTanggal(tanggal),
    jam: tanggalObj.toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    }),
    data,
    pembuat: extras.pembuat ?? "-",
  });

  return doc.getZip().generate({ type: "nodebuffer" });
};

const sendDocxDownload = (res, buffer, fileName) => {
  const outputPath = path.join(__dirname, "../public/output", fileName);

  if (!fs.existsSync(path.dirname(outputPath))) {
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  }

  fs.writeFileSync(outputPath, buffer);
  res.setHeader("Content-Disposition", `attachment; filename=${fileName}`);
  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  );
  res.send(buffer);
  fs.unlinkSync(outputPath);
};

const escapeLike = (value) =>
  String(value || "")
    .trim()
    .replace(/[\\%_]/g, "\\$&");

const parseFilterDate = (value, endOfDay) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ""));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (endOfDay) return new Date(year, month - 1, day, 23, 59, 59, 999);
  return new Date(year, month - 1, day, 0, 0, 0, 0);
};

const buildPengisianTankiWhere = async (query) => {
  const whereCondition = {};
  const start = parseFilterDate(query.startDate, false);
  const end = parseFilterDate(query.endDate, true);
  const tangkiId = parseInt(query.tangkiId, 10);
  const nomorSurat = escapeLike(query.nomorSurat);
  const statusBA = String(query.statusBA || "").trim();
  const mitraKeyword = escapeLike(query.mitra);
  const supirKeyword = escapeLike(query.supir);
  const platKeyword = escapeLike(query.plat);

  if (start || end) {
    whereCondition.tanggal = {};
    if (start) whereCondition.tanggal[Op.gte] = start;
    if (end) whereCondition.tanggal[Op.lte] = end;
  }

  if (Number.isInteger(tangkiId) && tangkiId > 0) {
    whereCondition.tangkiId = tangkiId;
  }

  if (nomorSurat) {
    whereCondition.nomorSurat = { [Op.like]: `%${nomorSurat}%` };
  }

  if (statusBA === "sudah") {
    whereCondition.BABongkarId = { [Op.ne]: null };
  } else if (statusBA === "belum") {
    whereCondition.BABongkarId = { [Op.is]: null };
  }

  if (!mitraKeyword && !supirKeyword && !platKeyword) {
    return whereCondition;
  }

  const matched = await pengisianTanki.findAll({
    attributes: ["id"],
    where: whereCondition,
    include: [
      {
        model: konfirmasiPenerimaan,
        attributes: [],
        through: { attributes: [] },
        required: true,
        include: [
          {
            model: suratJalan,
            attributes: [],
            required: true,
            include: [
              ...(mitraKeyword
                ? [
                    {
                      model: mitra,
                      attributes: [],
                      required: true,
                      where: { nama: { [Op.like]: `%${mitraKeyword}%` } },
                    },
                  ]
                : []),
              ...(supirKeyword
                ? [
                    {
                      model: supir,
                      attributes: [],
                      required: true,
                      where: { nama: { [Op.like]: `%${supirKeyword}%` } },
                    },
                  ]
                : []),
              ...(platKeyword
                ? [
                    {
                      model: transportir,
                      attributes: [],
                      required: true,
                      where: { plat: { [Op.like]: `%${platKeyword}%` } },
                    },
                  ]
                : []),
            ],
          },
        ],
      },
    ],
    raw: true,
  });

  const ids = [...new Set(matched.map((item) => item.id))];
  whereCondition.id = ids.length ? { [Op.in]: ids } : -1;
  return whereCondition;
};

module.exports = {
  getAllBABongkar: async (req, res) => {
    const page = parseInt(req.query.page) || 0;
    const limit = parseInt(req.query.limit) || 50;
    const offset = limit * page;
    const { startDate, endDate, tangkiId, baId } = req.query;

    try {
      const { whereCondition, emptyResult } = await buildBABongkarWhere({
        startDate,
        endDate,
        tangkiId,
        baId,
      });

      if (emptyResult) {
        return res.status(200).json({
          success: true,
          result: [],
          page,
          limit,
          totalRows: 0,
          totalPage: 0,
        });
      }

      const result = await BABongkar.findAll({
        where: whereCondition,
        limit,
        offset,
        order: [
          ["tanggal", "DESC"],
          ["createdAt", "DESC"],
        ],
        include: [
          {
            model: pengisianTanki,
            include: baBongkarPengisianInclude,
          },
          {
            model: BABongkarTanki,
            include: [{ model: tanki, attributes: ["id", "kode"] }],
          },
          {
            model: ujiLabK3S,
            as: "ujiLabK3S",
            include: [{ model: tanki, attributes: ["id", "kode"] }],
          },
          getUserKPBPNInclude(),
          {
            model: BAK3S,
            as: "BAK3S",
            include: [getUserKPBPNInclude()],
          },
        ],
      });

      const totalRows = await BABongkar.count({ where: whereCondition });
      const totalPage = Math.ceil(totalRows / limit);

      return res.status(200).json({
        success: true,
        result,
        page,
        limit,
        totalRows,
        totalPage,
      });
    } catch (err) {
      console.log(err);
      res.status(500).json({ error: err.message });
    }
  },

  getAllPengisianTanki: async (req, res) => {
    const page = parseInt(req.query.page) || 0;
    const limit = parseInt(req.query.limit) || 50;
    const offset = limit * page;
    try {
      const whereCondition = await buildPengisianTankiWhere(req.query);
      const result = await pengisianTanki.findAll({
        where: whereCondition,
        limit,
        offset,
        order: [
          ["tanggal", "DESC"],
          ["createdAt", "DESC"],
        ],
        include: [
          { model: tanki },
          {
            model: BABongkar,
            include: [{ model: BABongkarTanki }],
          },
          { model: satuanVolume },
          getUserKPBPNInclude(),
          {
            model: konfirmasiPenerimaan,
            through: { attributes: [] },
            include: [
              {
                model: suratJalan,
                include: [
                  { model: mitra },
                  { model: supir },
                  { model: transportir },
                  { model: satuanVolume },
                ],
              },
              { model: pegawai },
              getUserKPBPNInclude("userPK"),
              getUserKPBPNInclude("userLab"),
            ],
          },
        ],
      });
      const totalRows = await pengisianTanki.count({
        where: whereCondition,
      });
      const totalPage = Math.ceil(totalRows / limit);
      return res
        .status(200)
        .json({ success: true, result, page, limit, totalRows, totalPage });
    } catch (err) {
      console.log(err);
      res.status(500).json({ error: err.message });
    }
  },

  postPengisianTanki: async (req, res) => {
    console.log(req.body);
    const {
      tangkiId,
      tanggal,
      flowMeter,
      gross,
      net,
      cairanAwal,
      airAwal,
      cairanAkhir,
      airAkhir,
      penampilanVisual,
      warna,
      kandunganAir,
      catatan,
      saksi,
      satuanVolumeId,
      ids,
      jam: jamInput,
    } = req.body;
    const jam = normalizeJam(jamInput);
    if (jamInput && !jam) {
      return res.status(400).json({ message: "Format jam tidak valid" });
    }
    const userKPBPNId = resolveUserKPBPNId(req);
    const konfirmasiIds = parseKonfirmasiIds(ids);
    if (!konfirmasiIds.length) {
      return res.status(400).json({
        message:
          "Konfirmasi penerimaan wajib dipilih untuk membuat BAST",
      });
    }

    const transaction = await sequelize.transaction();
    try {
      const validKonfirmasi = await konfirmasiPenerimaan.findAll({
        where: { id: { [Op.in]: konfirmasiIds } },
        include: [
          {
            model: suratJalan,
            required: true,
            where: { statusSuratJalanId: 5 },
            include: [
              {
                model: mitra,
                include: [{ model: jenisMitra }],
              },
            ],
          },
        ],
        transaction,
      });

      if (validKonfirmasi.length !== konfirmasiIds.length) {
        await transaction.rollback();
        return res.status(400).json({
          error:
            "Hanya konfirmasi surat jalan berstatus BONGKAR yang dapat digunakan untuk pengisian tanki",
        });
      }

      const result = await pengisianTanki.create(
        {
          tangkiId,
          tanggal,
          jam,
          flowMeter,
          gross,
          net,
          cairanAwal,
          airAwal,
          cairanAkhir,
          airAkhir,
          penampilanVisual,
          warna,
          kandunganAir,
          catatan,
          saksi,
          satuanVolumeId: satuanVolumeId ? parseInt(satuanVolumeId, 10) : null,
          userKPBPNId,
        },
        { transaction },
      );

      await result.setKonfirmasiPenerimaans(konfirmasiIds, { transaction });

      const orderedKonfirmasi = konfirmasiIds
        .map((id) => validKonfirmasi.find((item) => item.id === id))
        .filter(Boolean);

      const nomorBAST = await generateNomorBAST({
        pengisianId: result.id,
        tanggal,
        konfirmasiList: orderedKonfirmasi,
        transaction,
      });

      await transaction.commit();

      const io = req.app.get("socketio");
      await notifyDashboardChange(io, {
        type: "pengisianTanki:created",
        title: "Pengisian Tanki",
        description: `BAST ${nomorBAST} dicatat (gross: ${gross}, net: ${net})`,
        entity: "pengisianTanki",
        entityId: result.id,
      });

      return res.status(200).json({
        message: "berhasil tambah data",
        nomorSurat: nomorBAST,
        id: result.id,
      });
    } catch (err) {
      await transaction.rollback();
      console.log(err);
      return res.status(err.statusCode || 500).json({
        message: err.message || err,
      });
    }
  },

  getAllTanki: async (req, res) => {
    try {
      const result = await tanki.findAll({
        order: [["kode", "ASC"]],
        include: [
          { model: daftarUnitKerja },
          { model: stasiunPengumpulMinyak },
          { model: satuanVolume },
        ],
      });
      const resultSatuanVolume = await satuanVolume.findAll({
        order: [["id", "ASC"]],
      });
      const resultStasiunPengumpulMinyak = await stasiunPengumpulMinyak.findAll(
        { order: [["nama", "ASC"]] },
      );
      return res.status(200).json({
        result,
        resultSatuanVolume,
        resultStasiunPengumpulMinyak,
      });
    } catch (err) {
      console.log(err);
      return res.status(500).json({ error: err.message });
    }
  },

  getVolumeTankiTerbaru: async (req, res) => {
    try {
      const { startDate, endDate, endTime } = req.query;
      const tankiList = await tanki.findAll({
        attributes: ["id"],
        order: [["id", "ASC"]],
      });

      const measurementWhere = {};
      if (startDate || endDate) {
        measurementWhere.tanggal = {};
        if (startDate) {
          measurementWhere.tanggal[Op.gte] = new Date(startDate);
        }
        if (endDate) {
          const end = new Date(endDate);
          end.setHours(23, 59, 59, 999);
          measurementWhere.tanggal[Op.lte] = end;
        }
      }
      if (endTime && /^([01]\d|2[0-3]):[0-5]\d$/.test(String(endTime))) {
        measurementWhere.jam = { [Op.lte]: String(endTime) };
      }

      const { whereCondition: baWhere } = await buildBABongkarWhere({
        startDate,
        endDate,
      });
      const baList = await BABongkar.findAll({
        where: baWhere,
        attributes: ["id", "tanggal", "ukuranCairan"],
        include: [
          {
            model: BABongkarTanki,
            attributes: [
              "tangkiId",
              "ukuranCairan",
              "ukuranCairanAkhir",
            ],
            include: [
              {
                model: tanki,
                attributes: ["id", "factorTank"],
              },
            ],
          },
        ],
        order: [["tanggal", "ASC"]],
      });
      const baByTanki = new Map();
      for (const ba of baList) {
        for (const detail of ba.BABongkarTankis || []) {
          const ukuranCairan = parseDecimalInput(
            detail.ukuranCairan ?? ba.ukuranCairan,
          );
          const ukuranCairanAkhir = parseDecimalInput(
            detail.ukuranCairanAkhir,
          );
          const factorTank = parseFactorTank(detail.tanki?.factorTank);
          const volumeKeluar =
            ukuranCairan === null ||
            ukuranCairanAkhir === null ||
            factorTank === null ||
            Number.isNaN(factorTank) ||
            factorTank <= 0
              ? 0
              : roundBarrelVolume(
                  (ukuranCairan - ukuranCairanAkhir) * factorTank,
                );
          const tankiId = detail.tangkiId ?? detail.tanki?.id;
          if (!tankiId) continue;
          if (!baByTanki.has(tankiId)) baByTanki.set(tankiId, []);
          baByTanki.get(tankiId).push({
            id: ba.id,
            tanggal: ba.tanggal,
            volume: volumeKeluar,
          });
        }
      }

      const result = await Promise.all(
        tankiList.map(async ({ id: tankiId }) => {
          const [stockOpname, pengisian] = await Promise.all([
            stockOpnameTanki.findOne({
              where: { tankiId, ...measurementWhere },
              attributes: [
                "id",
                "tankiId",
                "tinggiMinyak",
                "tinggiAir",
                "tanggal",
                "jam",
              ],
              order: [
                ["tanggal", "DESC"],
                ["jam", "DESC"],
                ["id", "DESC"],
              ],
            }),
            pengisianTanki.findOne({
              where: { tangkiId: tankiId, ...measurementWhere },
              attributes: [
                "id",
                "tangkiId",
                "cairanAwal",
                "airAwal",
                "cairanAkhir",
                "airAkhir",
                "tanggal",
                "jam",
              ],
              order: [
                ["tanggal", "DESC"],
                ["jam", "DESC"],
                ["id", "DESC"],
              ],
            }),
          ]);

          return {
            tankiId,
            stockOpname,
            pengisian,
            baBongkar: baByTanki.get(tankiId) || [],
          };
        }),
      );

      return res.status(200).json({ success: true, result });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: err.message });
    }
  },

  getKonfirmasiPenerimaan: async (req, res) => {
    try {
      const whereCondition = {};
      const availableForPengisian = isAvailableKonfirmasiQuery(
        req.query.availableForPengisian,
      );

      if (availableForPengisian) {
        const start = getLocalStartOfDaysAgo(2);
        whereCondition[Op.or] = [
          {
            id: {
              [Op.notIn]: sequelize.literal(
                "(SELECT konfirmasiPenerimaanId FROM pengisianTankiKonfirmasis)",
              ),
            },
          },
          {
            id: {
              [Op.in]: sequelize.literal(
                `(SELECT konfirmasiPenerimaanId FROM pengisianTankiKonfirmasis WHERE createdAt >= ${sequelize.escape(start)})`,
              ),
            },
          },
        ];
      }

      const result = await konfirmasiPenerimaan.findAll({
        where: whereCondition,
        include: [
          {
            model: suratJalan,
            required: availableForPengisian,
            where: availableForPengisian
              ? { statusSuratJalanId: 5 }
              : undefined,
            include: [
              { model: mitra },
              { model: transportir },
              { model: supir },
              { model: satuanVolume },
            ],
          },
          { model: pegawai },
          getUserKPBPNInclude("userPK"),
          getUserKPBPNInclude("userLab"),
          {
            model: pengisianTanki,
            through: { attributes: ["createdAt"] },
            include: [{ model: tanki, attributes: ["id", "kode"] }],
          },
        ],
        order: [["createdAt", "DESC"]],
      });

      return res.status(200).json({ result });
    } catch (err) {
      console.log(err);
      return res.status(500).json({ error: err.message });
    }
  },

  getCalonNomorBAST: async (req, res) => {
    const konfirmasiIds = parseKonfirmasiIds(
      String(req.query.ids || "").split(","),
    );
    if (!konfirmasiIds.length) {
      return res.status(400).json({
        message: "Konfirmasi penerimaan wajib dipilih untuk membuat BAST",
      });
    }

    try {
      const validKonfirmasi = await konfirmasiPenerimaan.findAll({
        where: { id: { [Op.in]: konfirmasiIds } },
        include: [
          {
            model: suratJalan,
            required: true,
            where: { statusSuratJalanId: 5 },
            include: [
              {
                model: mitra,
                include: [{ model: jenisMitra }],
              },
            ],
          },
        ],
      });

      if (validKonfirmasi.length !== konfirmasiIds.length) {
        return res.status(400).json({
          message:
            "Hanya konfirmasi surat jalan berstatus BONGKAR yang dapat digunakan untuk pengisian tanki",
        });
      }

      const orderedKonfirmasi = konfirmasiIds
        .map((id) => validKonfirmasi.find((item) => item.id === id))
        .filter(Boolean);
      const kpPertama = orderedKonfirmasi[0];
      const mitraData = kpPertama?.suratJalan?.mitra;

      if (!mitraData?.id) {
        throw httpError(
          400,
          "Data mitra tidak ditemukan untuk generate nomor BAST",
        );
      }

      const [dbNoBAST, dbMitra] = await Promise.all([
        nomorSuratKPBPN.findOne({ where: { id: 2 } }),
        mitra.findByPk(mitraData.id),
      ]);

      if (!dbNoBAST?.nomor) {
        throw httpError(500, "Template nomor surat BAST tidak ditemukan");
      }
      if (!dbMitra) {
        throw httpError(
          400,
          "Data mitra tidak ditemukan untuk generate nomor BAST",
        );
      }

      const nomorUrut = (parseInt(dbMitra.nomorUrut, 10) || 0) + 1;
      const nomorSurat = buildNomorBAST({
        template: dbNoBAST.nomor,
        nomorUrut,
        tanggal: req.query.tanggal,
        kpPertama,
      });

      return res.status(200).json({ success: true, nomorSurat });
    } catch (err) {
      console.error(err);
      return res.status(err.statusCode || 500).json({
        message: err.message || err,
      });
    }
  },

  getUjiLabK3S: async (req, res) => {
    const { tangkiId } = req.query;
    const whereCondition = {};

    if (tangkiId) {
      const parsed = parseInt(tangkiId, 10);
      if (!parsed) {
        return res.status(400).json({ error: "ID tanki tidak valid" });
      }
      whereCondition.tangkiId = parsed;
    }

    try {
      const result = await ujiLabK3S.findAll({
        where: whereCondition,
        include: [
          { model: tanki, attributes: ["id", "kode"] },
          { model: BABongkar, attributes: ["id", "tanggal"] },
        ],
        order: [
          ["createdAt", "DESC"],
          ["id", "DESC"],
        ],
      });

      return res.status(200).json({ result });
    } catch (err) {
      console.log(err);
      return res.status(500).json({ error: err.message });
    }
  },

  postUjiLabK3S: async (req, res) => {
    const { tangkiId, tanggal, api, BSNW, suhu, sg, kualitas } = req.body;

    const parsedTangkiId = parseInt(tangkiId, 10);
    const apiValue = parseDecimalInput(api);
    const bsnwValue = parseDecimalInput(BSNW);
    const suhuValue = parseDecimalInput(suhu);
    const sgValue = parseDecimalInput(sg);
    const kualitasValue = String(kualitas || "")
      .trim()
      .toUpperCase();

    if (
      !parsedTangkiId ||
      apiValue === null ||
      bsnwValue === null ||
      suhuValue === null ||
      sgValue === null ||
      !["OFFSPEC", "ONSPEC"].includes(kualitasValue)
    ) {
      return res.status(400).json({
        error:
          "Tanki, API, BSNW, suhu, SG, dan kualitas (OFFSPEC/ONSPEC) wajib diisi",
      });
    }

    try {
      const tank = await tanki.findByPk(parsedTangkiId);
      if (!tank) {
        return res.status(404).json({ error: "Tanki tidak ditemukan" });
      }

      let foto = null;
      if (req.file) {
        foto = `/uji-lab-k3s/${req.file.filename}`;
      }

      const result = await ujiLabK3S.create({
        tangkiId: parsedTangkiId,
        tanggal: tanggal ? new Date(tanggal) : new Date(),
        foto,
        api: apiValue,
        BSNW: bsnwValue,
        suhu: suhuValue,
        sg: sgValue,
        kualitas: kualitasValue,
      });

      const created = await ujiLabK3S.findByPk(result.id, {
        include: [
          { model: tanki, attributes: ["id", "kode"] },
          { model: BABongkar, attributes: ["id", "tanggal"] },
        ],
      });

      const io = req.app.get("socketio");
      await notifyDashboardChange(io, {
        type: "ujiLabK3S:created",
        title: "Uji Lab K3S",
        description: `Uji lab tanki ${tank.kode} dicatat (${kualitasValue})`,
        entity: "ujiLabK3S",
        entityId: result.id,
      });

      return res.status(200).json({
        message: "Uji lab K3S berhasil disimpan",
        result: created,
      });
    } catch (err) {
      console.log(err);
      return res.status(500).json({ error: err.message });
    }
  },

  deleteUjiLabK3S: async (req, res) => {
    const { id } = req.params;

    try {
      const existing = await ujiLabK3S.findByPk(id);
      if (!existing) {
        return res.status(404).json({ error: "Data uji lab tidak ditemukan" });
      }

      if (existing.BABongkarId) {
        return res.status(400).json({
          error:
            "Uji lab yang sudah dipakai untuk BA Bongkar tidak dapat dihapus",
        });
      }

      await ujiLabK3S.destroy({ where: { id } });
      return res.status(200).json({ message: "Uji lab K3S berhasil dihapus" });
    } catch (err) {
      console.log(err);
      return res.status(500).json({ error: err.message });
    }
  },

  postBAK3S: async (req, res) => {
    const BABongkarId = parseInt(req.body.BABongkarId, 10);
    if (!BABongkarId) {
      return res.status(400).json({ error: "BA Bongkar wajib dipilih" });
    }

    const parsed = parseBak3sPayload(req.body);
    if (parsed.error) {
      return res.status(400).json({ error: parsed.error });
    }

    try {
      const ba = await BABongkar.findByPk(BABongkarId);
      if (!ba) {
        return res.status(404).json({ error: "BA Bongkar tidak ditemukan" });
      }

      const existing = await BAK3S.findOne({ where: { BABongkarId } });
      if (existing) {
        return res.status(400).json({
          error: "BA Bongkar ini sudah memiliki BAK3S",
        });
      }

      const dokumen = req.file ? `/bak3s/${req.file.filename}` : null;
      const result = await BAK3S.create({
        BABongkarId,
        tanggal: parsed.tanggal,
        dokumen,
        api: parsed.api,
        BSNW: parsed.BSNW,
        produksi: parsed.produksi,
        sg: parsed.sg,
        air: parsed.air,
        userKPBPNId: resolveUserKPBPNId(req),
      });

      const io = req.app.get("socketio");
      await notifyDashboardChange(io, {
        type: "BAK3S:created",
        title: "BAK3S",
        description: `BAK3S dibuat untuk BA Bongkar #${BABongkarId}`,
        entity: "BAK3S",
        entityId: result.id,
      });

      return res.status(200).json({
        message: "BAK3S berhasil disimpan",
        result,
      });
    } catch (err) {
      console.log(err);
      return res.status(500).json({ error: err.message });
    }
  },

  editBAK3S: async (req, res) => {
    const { id } = req.params;
    const parsed = parseBak3sPayload(req.body);
    if (parsed.error) {
      return res.status(400).json({ error: parsed.error });
    }

    try {
      const existing = await BAK3S.findByPk(id);
      if (!existing) {
        return res.status(404).json({ error: "BAK3S tidak ditemukan" });
      }

      let dokumen = existing.dokumen;
      if (req.file) {
        deletePublicFile(existing.dokumen);
        dokumen = `/bak3s/${req.file.filename}`;
      }

      await BAK3S.update(
        {
          tanggal: parsed.tanggal,
          dokumen,
          api: parsed.api,
          BSNW: parsed.BSNW,
          produksi: parsed.produksi,
          sg: parsed.sg,
          air: parsed.air,
        },
        { where: { id } },
      );

      const result = await BAK3S.findByPk(id);
      const io = req.app.get("socketio");
      await notifyDashboardChange(io, {
        type: "BAK3S:updated",
        title: "BAK3S Diperbarui",
        description: `BAK3S BA Bongkar #${existing.BABongkarId} diperbarui`,
        entity: "BAK3S",
        entityId: result.id,
      });

      return res.status(200).json({
        message: "BAK3S berhasil diperbarui",
        result,
      });
    } catch (err) {
      console.log(err);
      return res.status(500).json({ error: err.message });
    }
  },

  deleteBAK3S: async (req, res) => {
    const { id } = req.params;

    try {
      const existing = await BAK3S.findByPk(id);
      if (!existing) {
        return res.status(404).json({ error: "BAK3S tidak ditemukan" });
      }

      deletePublicFile(existing.dokumen);
      await BAK3S.destroy({ where: { id } });

      const io = req.app.get("socketio");
      await notifyDashboardChange(io, {
        type: "BAK3S:deleted",
        title: "BAK3S Dihapus",
        description: `BAK3S BA Bongkar #${existing.BABongkarId} dihapus`,
        entity: "BAK3S",
        entityId: existing.id,
      });

      return res.status(200).json({ message: "BAK3S berhasil dihapus" });
    } catch (err) {
      console.log(err);
      return res.status(500).json({ error: err.message });
    }
  },

  getDetailBAK3S: async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (!id) {
      return res.status(400).json({ error: "ID BAK3S tidak valid" });
    }

    try {
      const result = await BAK3S.findByPk(id, {
        attributes: [
          "id",
          "BABongkarId",
          "userKPBPNId",
          "tanggal",
          "dokumen",
          "api",
          "BSNW",
          "produksi",
          "sg",
          "air",
        ],
        include: [
          userNamaInclude(),
          {
            model: BABongkar,
            attributes: [
              "id",
              "tanggal",
              "ukuranCairan",
              "ukuranAir",
              "userKPBPNId",
            ],
            include: [
              userNamaInclude(),
              {
                model: BABongkarTanki,
                attributes: [
                  "id",
                  "BABongkarId",
                  "tangkiId",
                  "ukuranCairan",
                  "ukuranAir",
                  "ukuranCairanAkhir",
                  "ukuranAirAkhir",
                ],
                include: [
                  { model: tanki, attributes: ["id", "kode", "factorTank"] },
                ],
              },
              {
                model: ujiLabK3S,
                as: "ujiLabK3S",
                attributes: [
                  "id",
                  "tangkiId",
                  "tanggal",
                  "api",
                  "BSNW",
                  "suhu",
                  "sg",
                  "kualitas",
                  "BABongkarId",
                ],
                include: [{ model: tanki, attributes: ["id", "kode"] }],
              },
              {
                model: pengisianTanki,
                attributes: [
                  "id",
                  "BABongkarId",
                  "tangkiId",
                  "tanggal",
                  "jam",
                  "nomorSurat",
                  "gross",
                  "net",
                  "kandunganAir",
                  "cairanAwal",
                  "airAwal",
                  "cairanAkhir",
                  "airAkhir",
                  "BSW",
                  "penampilanVisual",
                  "warna",
                  "flowMeter",
                  "saksi",
                  "catatan",
                  "satuanVolumeId",
                ],
                include: bak3sDetailPengisianInclude,
              },
            ],
          },
        ],
      });

      if (!result) {
        return res.status(404).json({ error: "BAK3S tidak ditemukan" });
      }

      return res.status(200).json({
        success: true,
        result: result.get({ plain: true }),
      });
    } catch (err) {
      console.log(err);
      return res.status(500).json({ error: err.message });
    }
  },

  getProduksiSumurK3S: async (req, res) => {
    const BAK3SId = parseInt(req.params.BAK3SId, 10);
    if (!BAK3SId) {
      return res.status(400).json({ error: "ID BAK3S tidak valid" });
    }

    try {
      const bak3sData = await loadBAK3SForProduksi(BAK3SId);
      if (!bak3sData) {
        return res.status(404).json({ error: "BAK3S tidak ditemukan" });
      }

      const related = collectRelatedMitraFromBA(bak3sData.BABongkar);
      const periodeMitra = entriMitraDariBA(bak3sData.BABongkar);
      const suratJalanIds = collectSuratJalanIdsFromBA(bak3sData.BABongkar);

      const [sumurHistorisIds, resultProduksi, resultSatuanVolume, resultProduksiSumber] =
        await Promise.all([
          sumurIdsUntukPeriodeMitra(periodeMitra, { termasukHariMulai: true }),
          produksiSumurK3S.findAll({
            attributes: ["sumurMinyakId", "produksi", "satuanVolumeId"],
            where: { BAK3SId },
            order: [["id", "ASC"]],
          }),
          satuanVolume.findAll({
            attributes: ["id", "satuan"],
            order: [["satuan", "ASC"]],
          }),
          suratJalanIds.length
            ? produksiSumur.findAll({
                attributes: [
                  "sumurMinyakId",
                  "produksi",
                  "satuanVolumeId",
                  "suratJalanId",
                ],
                where: { suratJalanId: suratJalanIds },
                include: [
                  { model: satuanVolume, attributes: ["id", "satuan"] },
                  { model: suratJalan, attributes: ["id", "nomor"] },
                ],
                order: [["id", "ASC"]],
              })
            : [],
        ]);

      const sumurIds = [
        ...new Set([
          ...sumurHistorisIds,
          ...resultProduksi.map((row) => row.sumurMinyakId),
          ...resultProduksiSumber.map((row) => row.sumurMinyakId),
        ]),
      ];
      const [riwayatMap, sumurRows] = await Promise.all([
        muatRiwayatSumur(sumurIds, opsiRiwayatDariEntri(periodeMitra)),
        sumurIds.length
          ? sumurMinyak.findAll({
              attributes: [
                "id",
                "nama",
                "nomor",
                "mitraId",
                "longitude",
                "latitude",
              ],
              where: { id: sumurIds },
              include: [{ model: mitra, attributes: ["id", "nama"] }],
              order: [["nama", "ASC"]],
            })
          : [],
      ]);
      const resultSumurMinyak = sumurRows.map((row) =>
        tempelMitraDariEntri(row.get({ plain: true }), periodeMitra, riwayatMap),
      );

      const savedSatuanVolumeId = resultProduksi.find(
        (item) => item.satuanVolumeId,
      )?.satuanVolumeId;
      const sumberSatuanVolumeId =
        pickDominantSatuanVolumeId(resultProduksiSumber);
      const drumSatuan = resultSatuanVolume.find(
        (item) => String(item.satuan || "").trim().toLowerCase() === "drum",
      );
      const defaultSatuanVolumeId =
        savedSatuanVolumeId ||
        sumberSatuanVolumeId ||
        drumSatuan?.id ||
        related.defaultSatuanVolumeId ||
        resultSatuanVolume[0]?.id ||
        null;
      const defaultSatuanName =
        resultSatuanVolume.find((item) => item.id === defaultSatuanVolumeId)
          ?.satuan || SUMBER_SATUAN_DEFAULT;
      const defaultProduksi = collectDefaultProduksiFromSumber(
        resultProduksiSumber,
        defaultSatuanName,
      );

      return res.status(200).json({
        success: true,
        relatedMitra: related.relatedMitra,
        defaultSatuanVolumeId,
        defaultSatuanName,
        defaultProduksi,
        resultProduksiSumber: resultProduksiSumber.map((row) => {
          const plain = row.get({ plain: true });
          return {
            sumurMinyakId: plain.sumurMinyakId,
            suratJalanId: plain.suratJalanId,
            suratJalan: plain.suratJalan
              ? { id: plain.suratJalan.id, nomor: plain.suratJalan.nomor }
              : null,
          };
        }),
        resultSumurMinyak,
        resultProduksi: resultProduksi.map((row) => ({
          sumurMinyakId: row.sumurMinyakId,
          produksi: row.produksi,
          satuanVolumeId: row.satuanVolumeId,
        })),
        resultSatuanVolume,
      });
    } catch (err) {
      console.log(err);
      return res.status(500).json({ error: err.message });
    }
  },

  saveProduksiSumurK3S: async (req, res) => {
    const { BAK3SId, items, satuanVolumeId } = req.body;

    if (!BAK3SId || !Array.isArray(items) || !satuanVolumeId) {
      return res.status(400).json({
        error: "Data produksi, satuan volume, dan BAK3S wajib diisi",
      });
    }

    const parsedBAK3SId = parseInt(BAK3SId, 10);
    const parsedSatuanVolumeId = parseInt(satuanVolumeId, 10);

    try {
      const [bak3sData, satuanProduksi] = await Promise.all([
        loadBAK3SForProduksi(parsedBAK3SId),
        satuanVolume.findByPk(parsedSatuanVolumeId),
      ]);

      if (!bak3sData) {
        return res.status(404).json({ error: "BAK3S tidak ditemukan" });
      }

      if (!satuanProduksi) {
        return res.status(400).json({ error: "Satuan volume tidak valid" });
      }

      const related = collectRelatedMitraFromBA(bak3sData.BABongkar);
      if (!related.relatedMitraIds.length) {
        return res.status(400).json({
          error:
            "BAK3S belum terhubung dengan mitra. Pastikan BA Bongkar memiliki pengisian tanki dan surat jalan.",
        });
      }

      const normalizedItems = items
        .map((item) => ({
          sumurMinyakId: parseInt(item.sumurMinyakId, 10),
          produksi: parseProduksiNumber(item.produksi),
        }))
        .filter((item) => item.sumurMinyakId && item.produksi > 0);

      const totalProduksiBarrel = normalizedItems.reduce(
        (sum, item) =>
          sum + convertVolumeToBarrel(item.produksi, satuanProduksi.satuan),
        0,
      );

      const produksiBak3sBarrel = Number(bak3sData.produksi) || 0;
      if (
        roundVolumeNumber(totalProduksiBarrel, 3) >
        roundVolumeNumber(produksiBak3sBarrel, 3)
      ) {
        return res.status(400).json({
          error: `Total produksi tidak boleh lebih dari produksi BAK3S (${bak3sData.produksi} barrel)`,
        });
      }

      const sumurIds = normalizedItems.map((item) => item.sumurMinyakId);
      const suratJalanIds = collectSuratJalanIdsFromBA(bak3sData.BABongkar);
      const [sumurMilikMitra, produksiTersimpan, produksiSumber] =
        await Promise.all([
          sumurIdsUntukPeriodeMitra(entriMitraDariBA(bak3sData.BABongkar), {
            termasukHariMulai: true,
          }),
          produksiSumurK3S.findAll({
            attributes: ["sumurMinyakId"],
            where: { BAK3SId: parsedBAK3SId },
          }),
          suratJalanIds.length
            ? produksiSumur.findAll({
                attributes: ["sumurMinyakId"],
                where: { suratJalanId: suratJalanIds },
              })
            : [],
        ]);
      const allowedSumurIds = new Set(
        [
          ...sumurMilikMitra,
          ...produksiTersimpan.map((row) => row.sumurMinyakId),
          ...produksiSumber.map((row) => row.sumurMinyakId),
        ]
          .map((id) => Number(id))
          .filter((id) => Number.isInteger(id) && id > 0),
      );

      const invalidSumurIds = sumurIds.filter(
        (sumurId) => !allowedSumurIds.has(sumurId),
      );
      if (invalidSumurIds.length) {
        const sumurRows = await sumurMinyak.findAll({
          attributes: ["id", "nama", "nomor"],
          where: { id: invalidSumurIds },
        });
        const sumurById = new Map(sumurRows.map((row) => [row.id, row]));

        return res.status(400).json({
          error: "Terdapat sumur minyak yang tidak valid untuk mitra terkait",
          sumurTidakValid: invalidSumurIds.map((id) => ({
            id,
            nama: sumurById.get(id)?.nama || null,
            nomor: sumurById.get(id)?.nomor || null,
          })),
        });
      }

      const transaction = await sequelize.transaction();

      try {
        await produksiSumurK3S.destroy({
          where: { BAK3SId: parsedBAK3SId },
          transaction,
        });

        const created = await produksiSumurK3S.bulkCreate(
          normalizedItems.map((item) => ({
            BAK3SId: parsedBAK3SId,
            sumurMinyakId: item.sumurMinyakId,
            produksi: item.produksi,
            satuanVolumeId: parsedSatuanVolumeId,
            tanggal:
              bak3sData.tanggal || bak3sData.BABongkar?.tanggal || new Date(),
          })),
          { transaction },
        );

        await transaction.commit();

        return res.status(200).json({
          success: true,
          message: "Produksi sumur K3S berhasil disimpan",
          result: created,
          totalProduksiBarrel,
        });
      } catch (txErr) {
        if (!transaction.finished) {
          await transaction.rollback();
        }
        throw txErr;
      }
    } catch (err) {
      console.log(err);
      return res.status(500).json({ error: err.message });
    }
  },

  hapusProduksiSumurK3S: async (req, res) => {
    const BAK3SId = parseInt(req.params.BAK3SId, 10);

    if (!BAK3SId) {
      return res.status(400).json({ error: "ID BAK3S tidak valid" });
    }

    try {
      const existing = await BAK3S.findByPk(BAK3SId);
      if (!existing) {
        return res.status(404).json({ error: "BAK3S tidak ditemukan" });
      }

      const deletedProduksi = await produksiSumurK3S.destroy({
        where: { BAK3SId },
      });

      return res.status(200).json({
        success: true,
        message: "Produksi sumur K3S berhasil dihapus",
        deletedProduksi,
      });
    } catch (err) {
      console.log(err);
      return res.status(500).json({ error: err.message });
    }
  },

  addTanki: async (req, res) => {
    const {
      unitKerjaId,
      stasiunPengumpulMinyakId,
      kode,
      kapasitas,
      factorTank,
      panjang,
      lebar,
      satuanVolumeId,
    } = req.body;
    try {
      const filePath = "tanki";
      let foto = null;
      if (req.file) {
        const { filename } = req.file;
        foto = `/${filePath}/${filename}`;
      }
      const result = await tanki.create({
        unitKerjaId: unitKerjaId ? parseInt(unitKerjaId, 10) : null,
        stasiunPengumpulMinyakId: stasiunPengumpulMinyakId
          ? parseInt(stasiunPengumpulMinyakId, 10)
          : null,
        kode,
        kapasitas: parseInt(kapasitas),
        foto,
        factorTank: parseFactorTank(factorTank),
        panjang: parseFactorTank(panjang),
        lebar: parseFactorTank(lebar),
        satuanVolumeId: satuanVolumeId ? parseInt(satuanVolumeId, 10) : null,
      });

      const io = req.app.get("socketio");
      await notifyDashboardChange(io, {
        type: "tanki:created",
        title: "Tanki Baru",
        description: `Tanki ${kode} ditambahkan`,
        entity: "tanki",
        entityId: result.id,
      });

      return res.status(200).json({ result });
    } catch (err) {
      console.log(err);
      return res.status(500).json({ error: err.message });
    }
  },

  editTanki: async (req, res) => {
    const { id } = req.params;
    const {
      unitKerjaId,
      stasiunPengumpulMinyakId,
      kode,
      kapasitas,
      factorTank,
      panjang,
      lebar,
      satuanVolumeId,
    } = req.body;
    try {
      const existing = await tanki.findByPk(id);
      if (!existing) {
        return res.status(404).json({ error: "Tanki tidak ditemukan" });
      }

      const filePath = "tanki";
      let foto = existing.foto;
      if (req.file) {
        foto = `/${filePath}/${req.file.filename}`;
      }

      await tanki.update(
        {
          unitKerjaId: unitKerjaId
            ? parseInt(unitKerjaId, 10)
            : existing.unitKerjaId,
          stasiunPengumpulMinyakId: stasiunPengumpulMinyakId
            ? parseInt(stasiunPengumpulMinyakId, 10)
            : null,
          kode,
          kapasitas: parseInt(kapasitas),
          foto,
          factorTank: parseFactorTank(factorTank),
          panjang: parseFactorTank(panjang),
          lebar: parseFactorTank(lebar),
          satuanVolumeId: satuanVolumeId ? parseInt(satuanVolumeId, 10) : null,
        },
        { where: { id } },
      );

      const result = await tanki.findByPk(id, {
        include: [
          { model: daftarUnitKerja },
          { model: stasiunPengumpulMinyak },
          { model: satuanVolume },
        ],
      });

      const io = req.app.get("socketio");
      await notifyDashboardChange(io, {
        type: "tanki:updated",
        title: "Tanki Diperbarui",
        description: `Data tanki ${kode} diperbarui`,
        entity: "tanki",
        entityId: result.id,
      });

      return res.status(200).json({ result });
    } catch (err) {
      console.log(err);
      return res.status(500).json({ error: err.message });
    }
  },

  deleteTanki: async (req, res) => {
    try {
      const { id } = req.params;
      const existing = await tanki.findByPk(id);
      if (!existing) {
        return res.status(404).json({ error: "Tanki tidak ditemukan" });
      }

      const pengisianCount = await pengisianTanki.count({
        where: { tangkiId: id },
      });
      if (pengisianCount > 0) {
        return res.status(400).json({
          error:
            "Tanki masih memiliki riwayat pengisian dan tidak dapat dihapus.",
        });
      }

      await tanki.destroy({ where: { id } });

      const io = req.app.get("socketio");
      await notifyDashboardChange(io, {
        type: "tanki:deleted",
        title: "Tanki Dihapus",
        description: `Tanki ${existing.kode} dihapus`,
        entity: "tanki",
        entityId: existing.id,
      });

      return res.status(200).json({ message: "Tanki berhasil dihapus" });
    } catch (err) {
      console.log(err);
      return res.status(500).json({ error: err.message });
    }
  },

  postBABongkar: async (req, res) => {
    const { tanggal } = req.body;
    const tankiGroups = parseTankiBAPayload(req.body);

    if (!tanggal) {
      return res
        .status(400)
        .json({ message: "Tanggal BA Bongkar wajib diisi" });
    }

    const pengisianIds = [
      ...new Set(tankiGroups.flatMap((group) => group.ids)),
    ];

    if (!pengisianIds.length) {
      return res
        .status(400)
        .json({ message: "Minimal satu pengisian tanki harus dipilih" });
    }

    const transaction = await sequelize.transaction();
    let committed = false;

    try {
      const pengisianList = await pengisianTanki.findAll({
        where: { id: { [Op.in]: pengisianIds } },
        include: pengisianIncludeForBA,
        transaction,
      });

      if (pengisianList.length !== pengisianIds.length) {
        throw new Error("Beberapa data pengisian tanki tidak ditemukan");
      }

      const sudahAdaBA = pengisianList.filter((item) => item.BABongkarId);
      if (sudahAdaBA.length) {
        throw new Error(
          "Beberapa pengisian tanki sudah memiliki BA Bongkar",
        );
      }

      const resolvedGroups = resolveBABongkarGroups(
        tankiGroups,
        pengisianList,
      );

      const ujiLabs = await assertTankiSiapBABongkar(
        resolvedGroups.map((group) => group.tangkiId),
        transaction,
      );

      assertUkuranBALengkap(resolvedGroups);

      const firstUkuran = parseUkuranBA(
        resolvedGroups[0]?.ukuranCairan,
        resolvedGroups[0]?.ukuranAir,
      );

      const resultBA = await BABongkar.create(
        {
          tanggal,
          ukuranCairan: firstUkuran.parsedUkuranCairan,
          ukuranAir: firstUkuran.parsedUkuranAir,
          userKPBPNId: resolveUserKPBPNId(req),
        },
        { transaction },
      );

      await BABongkarTanki.bulkCreate(
        resolvedGroups.map((group) => {
          const ukuran = parseUkuranBA(group.ukuranCairan, group.ukuranAir);
          return {
            BABongkarId: resultBA.id,
            tangkiId: group.tangkiId,
            ukuranCairan: ukuran.parsedUkuranCairan,
            ukuranAir: ukuran.parsedUkuranAir,
          };
        }),
        { transaction },
      );

      await pengisianTanki.update(
        { BABongkarId: resultBA.id },
        {
          where: { id: { [Op.in]: pengisianIds } },
          transaction,
        },
      );

      await ujiLabK3S.update(
        { BABongkarId: resultBA.id },
        {
          where: { id: { [Op.in]: ujiLabs.map((item) => item.id) } },
          transaction,
        },
      );

      await transaction.commit();
      committed = true;

      const io = req.app.get("socketio");
      await notifyDashboardChange(io, {
        type: "baBongkar:created",
        title: "BA Bongkar",
        description: `BA Bongkar dibuat untuk ${resolvedGroups.length} tanki (${pengisianIds.length} pengisian)`,
        entity: "BABongkar",
        entityId: resultBA.id,
      });

      const ukuranLookup = buildUkuranLookup(resultBA, resolvedGroups);
      const data = buildBABongkarRows(pengisianList, ukuranLookup);
      const pembuatUser = resultBA.userKPBPNId
        ? await userKPBPN.findByPk(resultBA.userKPBPNId, {
            attributes: ["nama"],
          })
        : null;
      const buffer = generateBABongkarBuffer(tanggal, data, {
        pembuat: pembuatUser?.nama ?? "-",
      });
      const outputFileName = `BA_Bongkar_${Date.now()}.docx`;

      sendDocxDownload(res, buffer, outputFileName);
    } catch (err) {
      if (!committed) {
        await transaction.rollback();
      }
      console.error("Error membuat BA Bongkar:", err);
      return res.status(500).json({
        message: err.message || "Gagal membuat BA Bongkar",
      });
    }
  },

  editBABongkar: async (req, res) => {
    const baId = parseInt(req.params.id, 10);
    const { tanggal } = req.body;
    const tankiGroups = parseTankiBAPayload(req.body);

    if (!baId) {
      return res.status(400).json({ message: "ID BA Bongkar tidak valid" });
    }

    if (!tanggal) {
      return res
        .status(400)
        .json({ message: "Tanggal BA Bongkar wajib diisi" });
    }

    const pengisianIds = [
      ...new Set(tankiGroups.flatMap((group) => group.ids)),
    ];

    if (!pengisianIds.length) {
      return res
        .status(400)
        .json({ message: "Minimal satu pengisian tanki harus dipilih" });
    }

    const transaction = await sequelize.transaction();
    let committed = false;

    try {
      const dataBA = await BABongkar.findByPk(baId, { transaction });
      if (!dataBA) {
        throw httpError(404, "BA Bongkar tidak ditemukan");
      }

      const pengisianList = await pengisianTanki.findAll({
        where: { id: { [Op.in]: pengisianIds } },
        include: pengisianIncludeForBA,
        transaction,
      });

      if (pengisianList.length !== pengisianIds.length) {
        throw httpError(400, "Beberapa data pengisian tanki tidak ditemukan");
      }

      const milikBALain = pengisianList.filter(
        (item) => item.BABongkarId && item.BABongkarId !== baId,
      );
      if (milikBALain.length) {
        throw httpError(
          400,
          "Beberapa pengisian tanki sudah masuk BA Bongkar lain",
        );
      }

      const resolvedGroups = resolveBABongkarGroups(
        tankiGroups,
        pengisianList,
      );
      assertUkuranBALengkap(resolvedGroups);

      const existingPengisian = await pengisianTanki.findAll({
        where: { BABongkarId: baId },
        attributes: ["id", "tangkiId"],
        transaction,
      });
      const existingDetails = await BABongkarTanki.findAll({
        where: { BABongkarId: baId },
        transaction,
      });

      const existingPengisianIds = new Set(
        existingPengisian.map((item) => item.id),
      );
      const existingTangkiIds = new Set([
        ...existingDetails.map((item) => item.tangkiId),
        ...existingPengisian.map((item) => item.tangkiId),
      ]);
      const nextTangkiIds = new Set(
        resolvedGroups.map((group) => group.tangkiId),
      );

      const newTangkiIds = [...nextTangkiIds].filter(
        (tangkiId) => !existingTangkiIds.has(tangkiId),
      );
      const removedTangkiIds = [...existingTangkiIds].filter(
        (tangkiId) => tangkiId && !nextTangkiIds.has(tangkiId),
      );

      const ujiLabsBaru = newTangkiIds.length
        ? await assertTankiSiapBABongkar(newTangkiIds, transaction)
        : [];

      const removedPengisianIds = [...existingPengisianIds].filter(
        (id) => !pengisianIds.includes(id),
      );
      const addedPengisianIds = pengisianIds.filter(
        (id) => !existingPengisianIds.has(id),
      );

      const firstUkuran = parseUkuranBA(
        resolvedGroups[0]?.ukuranCairan,
        resolvedGroups[0]?.ukuranAir,
      );

      await dataBA.update(
        {
          tanggal,
          ukuranCairan: firstUkuran.parsedUkuranCairan,
          ukuranAir: firstUkuran.parsedUkuranAir,
        },
        { transaction },
      );

      if (removedTangkiIds.length) {
        await BABongkarTanki.destroy({
          where: {
            BABongkarId: baId,
            tangkiId: { [Op.in]: removedTangkiIds },
          },
          transaction,
        });
        await ujiLabK3S.update(
          { BABongkarId: null },
          {
            where: {
              BABongkarId: baId,
              tangkiId: { [Op.in]: removedTangkiIds },
            },
            transaction,
          },
        );
      }

      for (const group of resolvedGroups) {
        const ukuran = parseUkuranBA(group.ukuranCairan, group.ukuranAir);
        const existingDetail = existingDetails.find(
          (item) => item.tangkiId === group.tangkiId,
        );

        if (existingDetail && !removedTangkiIds.includes(group.tangkiId)) {
          await existingDetail.update(
            {
              ukuranCairan: ukuran.parsedUkuranCairan,
              ukuranAir: ukuran.parsedUkuranAir,
            },
            { transaction },
          );
        } else if (!existingDetail) {
          await BABongkarTanki.create(
            {
              BABongkarId: baId,
              tangkiId: group.tangkiId,
              ukuranCairan: ukuran.parsedUkuranCairan,
              ukuranAir: ukuran.parsedUkuranAir,
            },
            { transaction },
          );
        }
      }

      if (removedPengisianIds.length) {
        await pengisianTanki.update(
          { BABongkarId: null },
          {
            where: {
              id: { [Op.in]: removedPengisianIds },
              BABongkarId: baId,
            },
            transaction,
          },
        );
      }

      if (addedPengisianIds.length) {
        await pengisianTanki.update(
          { BABongkarId: baId },
          {
            where: {
              id: { [Op.in]: addedPengisianIds },
              BABongkarId: { [Op.is]: null },
            },
            transaction,
          },
        );
      }

      if (ujiLabsBaru.length) {
        await ujiLabK3S.update(
          { BABongkarId: baId },
          {
            where: { id: { [Op.in]: ujiLabsBaru.map((item) => item.id) } },
            transaction,
          },
        );
      }

      await transaction.commit();
      committed = true;

      const io = req.app.get("socketio");
      await notifyDashboardChange(io, {
        type: "baBongkar:updated",
        title: "BA Bongkar Diperbarui",
        description: `BA Bongkar #${baId} diperbarui (${resolvedGroups.length} tanki, ${pengisianIds.length} pengisian)`,
        entity: "BABongkar",
        entityId: baId,
      });

      return res.status(200).json({
        message: "BA Bongkar berhasil diperbarui",
      });
    } catch (err) {
      if (!committed) {
        await transaction.rollback();
      }
      console.error("Error mengubah BA Bongkar:", err);
      return res.status(err.statusCode || 500).json({
        message: err.message || "Gagal mengubah BA Bongkar",
      });
    }
  },

  editUkuranAkhirBABongkar: async (req, res) => {
    const baId = Number(req.params.id);
    const tankiPayload = req.body?.tanki;

    if (!Number.isInteger(baId) || baId <= 0) {
      return res.status(400).json({ message: "ID BA Bongkar tidak valid" });
    }

    if (!Array.isArray(tankiPayload) || tankiPayload.length === 0) {
      return res
        .status(400)
        .json({ message: "Data ukuran akhir tanki wajib diisi" });
    }

    const parseUkuranAkhir = (value) => {
      if (value === null || value === undefined) return null;
      const normalized = String(value).trim().replace(",", ".");
      return normalized ? Number(normalized) : null;
    };

    const ukuranAkhir = tankiPayload.map((item) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        return {
          tangkiId: null,
          ukuranCairanAkhir: null,
          ukuranAirAkhir: null,
        };
      }

      const tangkiId = Number(item.tangkiId);
      const ukuranCairanAkhir = parseUkuranAkhir(item.ukuranCairanAkhir);
      const ukuranAirAkhir = parseUkuranAkhir(item.ukuranAirAkhir);

      return { tangkiId, ukuranCairanAkhir, ukuranAirAkhir };
    });

    if (
      ukuranAkhir.some(
        (item) =>
          !Number.isInteger(item.tangkiId) ||
          item.tangkiId <= 0 ||
          item.ukuranCairanAkhir === null ||
          !Number.isFinite(item.ukuranCairanAkhir) ||
          item.ukuranCairanAkhir < 0 ||
          item.ukuranAirAkhir === null ||
          !Number.isFinite(item.ukuranAirAkhir) ||
          item.ukuranAirAkhir < 0,
      )
    ) {
      return res.status(400).json({
        message:
          "Ukuran cairan akhir dan ukuran air akhir harus berupa angka nol atau lebih",
      });
    }

    const tangkiIds = ukuranAkhir.map((item) => item.tangkiId);
    if (new Set(tangkiIds).size !== tangkiIds.length) {
      return res
        .status(400)
        .json({ message: "Data tanki ukuran akhir tidak boleh duplikat" });
    }

    const transaction = await sequelize.transaction();
    let committed = false;

    try {
      const ba = await BABongkar.findByPk(baId, { transaction });
      if (!ba) {
        throw httpError(404, "BA Bongkar tidak ditemukan");
      }

      const details = await BABongkarTanki.findAll({
        where: { BABongkarId: baId },
        transaction,
      });
      const detailsByTangkiId = new Map(
        details.map((detail) => [detail.tangkiId, detail]),
      );
      const tangkiTidakSesuai = tangkiIds.some(
        (tangkiId) => !detailsByTangkiId.has(tangkiId),
      );

      if (tangkiTidakSesuai) {
        throw httpError(400, "Tanki tidak terdaftar pada BA Bongkar ini");
      }

      for (const item of ukuranAkhir) {
        await detailsByTangkiId.get(item.tangkiId).update(
          {
            ukuranCairanAkhir: item.ukuranCairanAkhir,
            ukuranAirAkhir: item.ukuranAirAkhir,
          },
          { transaction },
        );
      }

      await transaction.commit();
      committed = true;

      const io = req.app.get("socketio");
      await notifyDashboardChange(io, {
        type: "baBongkar:updated",
        title: "Ukuran Akhir BA Bongkar Diperbarui",
        description: `Ukuran akhir diperbarui untuk ${ukuranAkhir.length} tanki pada BA #${baId}`,
        entity: "BABongkar",
        entityId: baId,
      });

      return res.status(200).json({
        message: "Ukuran akhir BA Bongkar berhasil disimpan",
      });
    } catch (err) {
      if (!committed) {
        await transaction.rollback();
      }
      console.error("Error menyimpan ukuran akhir BA Bongkar:", err);
      return res.status(err.statusCode || 500).json({
        message: err.message || "Gagal menyimpan ukuran akhir BA Bongkar",
      });
    }
  },

  cetakBABongkar: async (req, res) => {
    try {
      const { BABongkarId } = req.body;

      if (!BABongkarId) {
        return res
          .status(400)
          .json({ message: "ID BA Bongkar wajib diisi" });
      }

      const baId = parseInt(BABongkarId, 10);
      const dataBA = await BABongkar.findByPk(baId, {
        include: [getUserKPBPNInclude()],
      });

      if (!dataBA) {
        return res
          .status(404)
          .json({ message: "BA Bongkar tidak ditemukan" });
      }

      const pengisianList = await pengisianTanki.findAll({
        where: { BABongkarId: baId },
        include: pengisianIncludeForBA,
        order: [["id", "ASC"]],
      });

      if (!pengisianList.length) {
        return res.status(404).json({
          message: "Data pengisian tanki untuk BA Bongkar tidak ditemukan",
        });
      }

      const tankiDetails = await BABongkarTanki.findAll({
        where: { BABongkarId: baId },
      });
      const ukuranLookup = buildUkuranLookup(dataBA, tankiDetails);
      const data = buildBABongkarRows(pengisianList, ukuranLookup);
      const buffer = generateBABongkarBuffer(dataBA.tanggal, data, {
        pembuat: dataBA.userKPBPN?.nama ?? "-",
      });
      const outputFileName = `BA_Bongkar_${baId}_${Date.now()}.docx`;

      sendDocxDownload(res, buffer, outputFileName);
    } catch (err) {
      console.error("Error cetak ulang BA Bongkar:", err);
      return res.status(500).json({
        message: err.message || "Gagal mencetak ulang BA Bongkar",
      });
    }
  },

  cetakBAST: async (req, res) => {
    try {
      const { id } = req.body;

      if (!id) {
        return res
          .status(400)
          .json({ message: "ID pengisian tanki wajib diisi" });
      }

      const dataPengisian = await pengisianTanki.findOne({
        where: { id: parseInt(id, 10) },
        include: [
          { model: tanki },
          getUserKPBPNInclude(),
          {
            model: konfirmasiPenerimaan,
            through: { attributes: [] },
            include: [
              {
                model: suratJalan,
                include: [
                  { model: transportir },
                  { model: supir },
                  { model: mitra, include: [{ model: jenisMitra }] },
                ],
              },
              { model: pegawai },
            ],
          },
        ],
      });

      if (!dataPengisian) {
        return res
          .status(404)
          .json({ message: "Data pengisian tanki tidak ditemukan" });
      }

      const konfirmasiList = dataPengisian.konfirmasiPenerimaans || [];
      let nomorBAST = dataPengisian.nomorSurat;

      if (!nomorBAST) {
        const nomorTransaction = await sequelize.transaction();
        try {
          nomorBAST = await generateNomorBAST({
            pengisianId: parseInt(id, 10),
            tanggal:
              dataPengisian.tanggal ||
              dataPengisian.createdAt ||
              new Date(),
            konfirmasiList,
            transaction: nomorTransaction,
          });
          await nomorTransaction.commit();
        } catch (err) {
          await nomorTransaction.rollback();
          return res.status(err.statusCode || 500).json({
            message: err.message || "Gagal generate nomor BAST",
          });
        }
      }
      const grossNum = parseInt(dataPengisian.gross, 10) || 0;
      const netNum = parseInt(dataPengisian.net, 10) || 0;
      const tanggalSumber =
        dataPengisian.tanggal || dataPengisian.createdAt || new Date();
      const tanggalObj = new Date(tanggalSumber);

      const data = konfirmasiList.map((kp, index) => ({
        no: index + 1,
        noPol: kp.suratJalan?.transportir?.plat || "-",
        nama: kp.suratJalan?.supir?.nama || kp.suratJalan?.mitra?.nama || "-",
        kapasitas:
          kp.suratJalan?.transportir?.kapasitas ??
          kp.volume ??
          kp.suratJalan?.volume ??
          "-",
        nomorBA: kp.nomor || "-",
      }));

      const templatePath = await getActiveTemplateFilePath("BAST");
      if (!templatePath) {
        return res.status(400).json({
          message:
            "Template BAST aktif tidak ditemukan. Unggah dan aktifkan template pada menu Template Dokumen KPBPN.",
        });
      }

      const content = fs.readFileSync(templatePath, "binary");
      const zip = new PizZip(content);

      const doc = new Docxtemplater(zip, {
        paragraphLoop: true,
        linebreaks: true,
      });

      const tanggalValid = !Number.isNaN(tanggalObj.getTime());
      doc.render({
        nomor: nomorBAST,
        hari: tanggalValid ? HARI_BAST[tanggalObj.getDay()] : "-",
        tanggal: tanggalValid ? String(tanggalObj.getDate()) : "-",
        bulan: tanggalValid ? BULAN_BAST[tanggalObj.getMonth()] : "-",
        tahun: tanggalValid ? String(tanggalObj.getFullYear()) : "-",
        jam:
          formatJamDokumen(dataPengisian.jam) ||
          (tanggalValid
            ? tanggalObj.toLocaleTimeString("id-ID", {
                hour: "2-digit",
                minute: "2-digit",
              })
            : "-"),
        noTanki: dataPengisian.tanki?.kode || "-",
        beratJenis: dataPengisian.flowMeter ?? "-",
        penampilan: dataPengisian.penampilanVisual ?? "-",
        warna: dataPengisian.warna ?? "-",
        air: dataPengisian.kandunganAir ?? "-",
        BSW:
          formatNilaiKonfirmasi(konfirmasiList, "BSNW") ??
          dataPengisian.BSW ??
          "-",
        GS: formatNilaiKonfirmasi(konfirmasiList, "SG") ?? "-",
        API: formatNilaiKonfirmasi(konfirmasiList, "api") ?? "-",
        gross: dataPengisian.gross ?? 0,
        net: dataPengisian.net ?? 0,
        loss: grossNum - netNum,
        catatan: dataPengisian.catatan ?? "-",
        pembuat: dataPengisian.userKPBPN?.nama ?? "-",
        data,
      });

      const docxBuffer = doc.getZip().generate({ type: "nodebuffer" });
      const format = String(req.body?.format || req.query?.format || "docx")
        .trim()
        .toLowerCase();
      const isDocx = format === "docx" || format === "doc" || format === "word";
      const fileBuffer = isDocx ? docxBuffer : await convertDocxToPdf(docxBuffer);
      const extension = isDocx ? "docx" : "pdf";
      const safeKode = String(dataPengisian.tanki?.kode || id).replace(
        /[\\/:*?"<>|]/g,
        "-",
      );
      const outputFileName = `BAST_${safeKode}_${Date.now()}.${extension}`;
      const encodedFileName = encodeURIComponent(outputFileName);

      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${outputFileName}"; filename*=UTF-8''${encodedFileName}`,
      );
      res.setHeader(
        "Content-Type",
        isDocx
          ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          : "application/pdf",
      );

      return res.send(fileBuffer);
    } catch (err) {
      console.error("Error generating BAST:", err);
      return res.status(500).json({
        message: String(err.message || err.toString()).replace(
          /surat jalan/gi,
          "BAST",
        ),
        code: 500,
      });
    }
  },
  editPengisianTanki: async (req, res) => {
    const { id } = req.params;
    const {
      tangkiId,
      tanggal,
      flowMeter,
      gross,
      net,
      penampilanVisual,
      warna,
      kandunganAir,
      catatan,
      saksi,
      satuanVolumeId,
      nomorSurat,
      ids,
      jam: jamInput,
    } = req.body;
    const jamProvided = Object.prototype.hasOwnProperty.call(req.body, "jam");
    const jam = jamProvided ? normalizeJam(jamInput) : undefined;
    if (jamProvided && jamInput && !jam) {
      return res.status(400).json({ message: "Format jam tidak valid" });
    }
    const transaction = await sequelize.transaction();

    try {
      const existing = await pengisianTanki.findByPk(id, { transaction });

      if (!existing) {
        await transaction.rollback();
        return res.status(404).json({
          message: "Data pengisian tanki tidak ditemukan",
        });
      }

      const nomorSuratValue =
        nomorSurat === undefined
          ? existing.nomorSurat
          : String(nomorSurat).trim() || null;

      await pengisianTanki.update(
        {
          tangkiId,
          tanggal,
          ...(jamProvided ? { jam } : {}),
          flowMeter,
          gross,
          net,
          penampilanVisual,
          warna,
          kandunganAir,
          catatan,
          saksi,
          nomorSurat: nomorSuratValue,
          satuanVolumeId: satuanVolumeId
            ? parseInt(satuanVolumeId, 10)
            : null,
        },
        { where: { id }, transaction },
      );

      await existing.setKonfirmasiPenerimaans(parseKonfirmasiIds(ids), {
        transaction,
      });

      await transaction.commit();

      const io = req.app.get("socketio");
      await notifyDashboardChange(io, {
        type: "pengisianTanki:updated",
        title: "Pengisian Tanki",
        description: `Data pengisian tanki #${id} diperbarui`,
        entity: "pengisianTanki",
        entityId: parseInt(id, 10),
      });

      return res.status(200).json({
        message: "Data pengisian tanki berhasil diperbarui",
      });
    } catch (err) {
      await transaction.rollback();
      console.log(err);
      return res.status(500).json({
        message: err.message || err.toString(),
      });
    }
  },

  deletePengisianTanki: async (req, res) => {
    const { id } = req.params;
    const transaction = await sequelize.transaction();

    try {
      const existing = await pengisianTanki.findByPk(id, { transaction });

      if (!existing) {
        await transaction.rollback();
        return res.status(404).json({
          message: "Data pengisian tanki tidak ditemukan",
        });
      }

      await existing.setKonfirmasiPenerimaans([], { transaction });
      await pengisianTanki.destroy({ where: { id }, transaction });
      await transaction.commit();

      const io = req.app.get("socketio");
      await notifyDashboardChange(io, {
        type: "pengisianTanki:deleted",
        title: "Pengisian Tanki",
        description: `Data pengisian tanki #${id} dihapus`,
        entity: "pengisianTanki",
        entityId: parseInt(id, 10),
      });

      return res.status(200).json({
        message: "Data pengisian tanki berhasil dihapus",
      });
    } catch (err) {
      await transaction.rollback();
      console.log(err);
      return res.status(500).json({
        message: err.message || err.toString(),
      });
    }
  },

  getStokOpname: async (req, res) => {
    const { startDate, endDate, tangkiId } = req.query;

    try {
      const parsedTangkiId = tangkiId ? parseInt(tangkiId, 10) : null;

      const buildDateRange = () => {
        const range = {};
        if (startDate) {
          range[Op.gte] = new Date(startDate);
        }
        if (endDate) {
          const end = new Date(endDate);
          end.setHours(23, 59, 59, 999);
          range[Op.lte] = end;
        }
        return Object.keys(range).length ? range : null;
      };

      const toDateKey = (value) => {
        if (!value) return null;
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return null;
        return date.toISOString().split("T")[0];
      };

      const pengisianWhere = {};
      const pengisianDateRange = buildDateRange();
      if (pengisianDateRange) {
        pengisianWhere.tanggal = pengisianDateRange;
      }
      if (parsedTangkiId) {
        pengisianWhere.tangkiId = parsedTangkiId;
      }

      const baWhere = {};
      const baDateRange = buildDateRange();
      if (baDateRange) {
        baWhere.tanggal = baDateRange;
      }

      const SATUAN = "barrel";

      const calcKeluarBarrel = (ukuranCairan, ukuranAir, factorTank) => {
        const ukuran = parseUkuranBA(ukuranCairan, ukuranAir);
        const factor = Number(factorTank);
        if (
          ukuran.uMin === null ||
          Number.isNaN(factor) ||
          factor <= 0
        ) {
          return 0;
        }
        return roundBarrelVolume(ukuran.uMin * factor);
      };

      const pengisianInclude = [
        { model: tanki },
        {
          model: BABongkar,
          include: [{ model: BABongkarTanki }],
        },
        { model: satuanVolume },
      ];

      const baPengisianWhere = parsedTangkiId
        ? { tangkiId: parsedTangkiId }
        : undefined;

      const [pengisianList, baList] = await Promise.all([
        pengisianTanki.findAll({
          where: pengisianWhere,
          include: pengisianInclude,
          order: [
            ["tanggal", "ASC"],
            ["id", "ASC"],
          ],
        }),
        BABongkar.findAll({
          where: baWhere,
          include: [
            {
              model: pengisianTanki,
              where: baPengisianWhere,
              required: Boolean(parsedTangkiId),
              include: [{ model: tanki }],
            },
            { model: BABongkarTanki },
          ],
          order: [
            ["tanggal", "ASC"],
            ["id", "ASC"],
          ],
        }),
      ]);

      const rowMap = new Map();

      const getOrCreateRow = (dateKey, tangkiIdValue, tankInfo = {}) => {
        const key = `${dateKey}|${tangkiIdValue}`;
        if (!rowMap.has(key)) {
          rowMap.set(key, {
            tanggal: dateKey,
            tangkiId: tangkiIdValue,
            kode: tankInfo.kode || "-",
            satuan: SATUAN,
            masuk: 0,
            keluar: 0,
            jumlahMasuk: 0,
            jumlahKeluar: 0,
            ukuranCairan: null,
            ukuranAir: null,
            baIds: [],
            detailMasuk: [],
            detailKeluar: [],
          });
        }

        const row = rowMap.get(key);
        if ((!row.kode || row.kode === "-") && tankInfo.kode) {
          row.kode = tankInfo.kode;
        }
        row.satuan = SATUAN;
        return row;
      };

      for (const item of pengisianList) {
        const dateKey = toDateKey(item.tanggal || item.createdAt);
        const tangkiIdValue = item.tangkiId ?? item.tanki?.id;
        if (!dateKey || !tangkiIdValue) continue;

        const row = getOrCreateRow(dateKey, tangkiIdValue, {
          kode: item.tanki?.kode,
        });

        const satuanAsli = item.satuanVolume?.satuan || "Barrel";
        const grossBarrel = roundBarrelVolume(
          convertVolumeToBarrel(item.gross, satuanAsli),
        );
        const netBarrel = roundBarrelVolume(
          convertVolumeToBarrel(item.net, satuanAsli),
        );

        row.masuk += grossBarrel;
        row.jumlahMasuk += 1;
        row.detailMasuk.push({
          id: item.id,
          gross: item.gross,
          net: item.net,
          grossBarrel,
          netBarrel,
          satuan: satuanAsli,
          tanggal: item.tanggal || item.createdAt,
          BABongkarId: item.BABongkarId,
        });
      }

      for (const ba of baList) {
        const dateKey = toDateKey(ba.tanggal);
        if (!dateKey) continue;

        const byTank = new Map();
        for (const item of ba.pengisianTankis || []) {
          const tangkiIdValue = item.tangkiId ?? item.tanki?.id;
          if (!tangkiIdValue) continue;

          if (!byTank.has(tangkiIdValue)) {
            byTank.set(tangkiIdValue, {
              kode: item.tanki?.kode,
              factorTank: item.tanki?.factorTank,
              pengisianIds: [],
            });
          }

          const group = byTank.get(tangkiIdValue);
          group.pengisianIds.push(item.id);
        }

        for (const [tangkiIdValue, group] of byTank.entries()) {
          const row = getOrCreateRow(dateKey, tangkiIdValue, {
            kode: group.kode,
          });

          const ukuranDetail = (ba.BABongkarTankis || []).find(
            (detail) => detail.tangkiId === tangkiIdValue,
          );
          const ukuranCairan =
            ukuranDetail?.ukuranCairan ?? ba.ukuranCairan;
          const ukuranAir = ukuranDetail?.ukuranAir ?? ba.ukuranAir;

          const volumeKeluar = calcKeluarBarrel(
            ukuranCairan,
            ukuranAir,
            group.factorTank,
          );

          row.keluar += volumeKeluar;
          row.jumlahKeluar += 1;

          if (row.ukuranCairan === null && ukuranCairan !== null) {
            row.ukuranCairan = ukuranCairan;
          }
          if (row.ukuranAir === null && ukuranAir !== null) {
            row.ukuranAir = ukuranAir;
          }

          if (!row.baIds.includes(ba.id)) {
            row.baIds.push(ba.id);
          }

          row.detailKeluar.push({
            baId: ba.id,
            ukuranCairan,
            ukuranAir,
            volume: volumeKeluar,
            pengisianIds: group.pengisianIds,
          });
        }
      }

      const result = Array.from(rowMap.values())
        .map((row) => {
          const masuk = roundBarrelVolume(row.masuk);
          const keluar = roundBarrelVolume(row.keluar);
          return {
            ...row,
            masuk,
            keluar,
            selisih: roundBarrelVolume(masuk - keluar),
          };
        })
        .sort((a, b) => {
          if (a.tanggal !== b.tanggal) {
            return b.tanggal.localeCompare(a.tanggal);
          }
          return String(a.kode).localeCompare(String(b.kode), "id");
        });

      return res.status(200).json({
        success: true,
        result,
        totalRows: result.length,
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: err.message });
    }
  },

  getRiwayatTanki: async (req, res) => {
    const page = parseInt(req.query.page, 10) || 0;
    const limit = parseInt(req.query.limit, 10) || 50;
    const offset = limit * page;
    const { tangkiId, startDate, endDate, isiSaatIni, search } = req.query;

    try {
      const parsedTangkiId = tangkiId ? parseInt(tangkiId, 10) : null;
      const onlyCurrent = isAvailableKonfirmasiQuery(isiSaatIni);
      const searchTerm = String(search || "").trim().toLowerCase();

      const pengisianWhere = {};
      if (Number.isInteger(parsedTangkiId) && parsedTangkiId > 0) {
        pengisianWhere.tangkiId = parsedTangkiId;
      }
      if (onlyCurrent) {
        pengisianWhere.BABongkarId = null;
      }

      const dateRange = {};
      if (startDate) {
        dateRange[Op.gte] = new Date(startDate);
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        dateRange[Op.lte] = end;
      }
      if (Object.keys(dateRange).length) {
        pengisianWhere.tanggal = dateRange;
      }

      const toNumberOrNull = (value) => {
        if (value === null || value === undefined || value === "") return null;
        const num = Number(value);
        return Number.isNaN(num) ? null : num;
      };

      const pengisianList = await pengisianTanki.findAll({
        where: pengisianWhere,
        include: [
          {
            model: tanki,
            include: [
              { model: satuanVolume, attributes: ["id", "satuan"] },
              {
                model: stasiunPengumpulMinyak,
                attributes: ["id", "nama"],
              },
            ],
          },
          { model: satuanVolume, attributes: ["id", "satuan"] },
          { model: BABongkar, attributes: ["id", "tanggal"] },
          {
            model: konfirmasiPenerimaan,
            through: { attributes: [] },
            include: [
              {
                model: suratJalan,
                include: [
                  { model: mitra, attributes: ["id", "nama", "kode"] },
                  { model: supir, attributes: ["id", "nama"] },
                  { model: transportir, attributes: ["id", "plat"] },
                  { model: satuanVolume, attributes: ["id", "satuan"] },
                  { model: statusSuratJalan, attributes: ["id", "status"] },
                ],
              },
              { model: pegawai, attributes: ["id", "nama"] },
              getUserKPBPNInclude("userPK"),
              getUserKPBPNInclude("userLab"),
            ],
          },
        ],
        order: [
          ["tanggal", "DESC"],
          ["id", "DESC"],
        ],
      });

      const rowMap = new Map();

      for (const item of pengisianList) {
        const tangkiIdValue = item.tangkiId ?? item.tanki?.id;
        const tankiKode = item.tanki?.kode || "-";
        const sudahDibongkar = Boolean(item.BABongkarId);

        for (const kp of item.konfirmasiPenerimaans || []) {
          const sj = kp.suratJalan;
          const rowKey = `${tangkiIdValue || 0}|${kp.id}`;
          const satuanName =
            sj?.satuanVolume?.satuan ||
            item.satuanVolume?.satuan ||
            "Barrel";
          const volumeRaw =
            toNumberOrNull(kp.volume) ?? toNumberOrNull(sj?.volume);
          const volumeBarrel =
            volumeRaw != null
              ? roundBarrelVolume(convertVolumeToBarrel(volumeRaw, satuanName))
              : 0;

          if (!rowMap.has(rowKey)) {
            rowMap.set(rowKey, {
              konfirmasiId: kp.id,
              nomorKonfirmasi: kp.nomor || null,
              tanggalKonfirmasi: kp.tanggal || null,
              volume: volumeRaw,
              volumeBarrel,
              satuan: satuanName,
              api: toNumberOrNull(kp.api),
              BSNW: toNumberOrNull(kp.BSNW),
              catatan: kp.catatan || null,
              suratJalanId: sj?.id || kp.suratJalanId || null,
              nomorSuratJalan: sj?.nomor || null,
              tanggalSuratJalan: sj?.tanggal || null,
              mitra: sj?.mitra?.nama || null,
              mitraKode: sj?.mitra?.kode || null,
              supir: sj?.supir?.nama || null,
              plat: sj?.transportir?.plat || null,
              statusSuratJalan: sj?.statusSuratJalan?.status || null,
              petugasPK: kp.userPK?.nama || kp.pegawai?.nama || null,
              petugasLab: kp.userLab?.nama || null,
              tankiId: tangkiIdValue,
              tankiKode,
              masihDiTanki: !sudahDibongkar,
              pengisian: [],
            });
          }

          const row = rowMap.get(rowKey);
          if (!sudahDibongkar) {
            row.masihDiTanki = true;
          }
          if (!row.pengisian.some((p) => p.id === item.id)) {
            row.pengisian.push({
              id: item.id,
              nomorSurat: item.nomorSurat || null,
              tanggal: item.tanggal || item.createdAt,
              gross: item.gross,
              net: item.net,
              satuan: item.satuanVolume?.satuan || satuanName,
              BABongkarId: item.BABongkarId || null,
              tanggalBongkar: item.BABongkar?.tanggal || null,
              sudahDibongkar,
              tankiId: tangkiIdValue,
              tankiKode,
            });
          }
        }
      }

      const toTime = (value) => {
        if (!value) return 0;
        const time = new Date(value).getTime();
        return Number.isNaN(time) ? 0 : time;
      };

      for (const row of rowMap.values()) {
        row.pengisian.sort((a, b) => toTime(b.tanggal) - toTime(a.tanggal));
        row.tanggalPengisian =
          row.pengisian[0]?.tanggal ||
          row.tanggalKonfirmasi ||
          row.tanggalSuratJalan ||
          null;
      }

      const matchesSearch = (row) => {
        if (!searchTerm) return true;
        const haystack = [
          row.nomorSuratJalan,
          row.nomorKonfirmasi,
          row.mitra,
          row.mitraKode,
          row.supir,
          row.plat,
          row.tankiKode,
          ...(row.pengisian || []).map((item) => item.nomorSurat),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return haystack.includes(searchTerm);
      };

      const allRows = Array.from(rowMap.values())
        .filter(matchesSearch)
        .sort((a, b) => {
          const diff = toTime(b.tanggalPengisian) - toTime(a.tanggalPengisian);
          if (diff !== 0) return diff;
          return String(b.nomorSuratJalan || "").localeCompare(
            String(a.nomorSuratJalan || ""),
          );
        });

      const uniqueSj = new Set(
        allRows.map((row) => row.suratJalanId).filter(Boolean),
      );
      const totalVolumeBarrel = roundBarrelVolume(
        allRows.reduce((sum, row) => sum + (Number(row.volumeBarrel) || 0), 0),
      );

      let tankiInfo = null;
      if (Number.isInteger(parsedTangkiId) && parsedTangkiId > 0) {
        tankiInfo = await tanki.findByPk(parsedTangkiId, {
          include: [
            { model: satuanVolume, attributes: ["id", "satuan"] },
            {
              model: stasiunPengumpulMinyak,
              attributes: ["id", "nama"],
            },
          ],
        });
      }

      return res.status(200).json({
        success: true,
        tanki: tankiInfo,
        result: allRows.slice(offset, offset + limit),
        page,
        limit,
        totalRows: allRows.length,
        totalPage: Math.ceil(allRows.length / limit) || 0,
        ringkasan: {
          jumlahSuratJalan: uniqueSj.size,
          jumlahKonfirmasi: allRows.length,
          jumlahPengisian: pengisianList.length,
          totalVolumeBarrel,
          jumlahMasihDiTanki: allRows.filter((row) => row.masihDiTanki).length,
        },
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: err.message });
    }
  },

  getTankiMonitoring: async (req, res) => {
    try {
      const result = await tanki.findAll({
        include: [
          {
            model: daftarUnitKerja,
          },
          { model: satuanVolume },
          {
            model: pengisianTanki,
            where: {
              BABongkarId: null,
            },
            required: true,
          },
        ],
      });

      return res.status(200).json({ result });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: err.message });
    }
  },
};
