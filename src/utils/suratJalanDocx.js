const fs = require("fs");
const path = require("path");
const PizZip = require("pizzip");
const Docxtemplater = require("docxtemplater");
const ImageModule = require("docxtemplater-image-module-free");
const sharp = require("sharp");
const { generateQrWithLogo } = require("../lib/qrcodeWithLogo");
const { buildFrontendPathUrl } = require("../lib/frontendBaseUrl");
const { resolvePublicFilePath } = require("./templateKPBPN");

let sizeOf;
try {
  sizeOf = require("image-size");
} catch (_) {
  sizeOf = null;
}

const ukuranLogoMitra = new Map();
const PNG_KOSONG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMB/6X9lNwAAAAASUVORK5CYII=",
  "base64",
);

const BULAN = [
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

const HARI = [
  "minggu",
  "senin",
  "selasa",
  "rabu",
  "kamis",
  "jumat",
  "sabtu",
];

function formatTanggalIndonesia(date) {
  if (!date) return "-";
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return "-";
  return `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`;
}

function formatTanggalJamIndonesia(date) {
  if (!date) return "-";
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return "-";
  const menit = String(d.getMinutes()).padStart(2, "0");
  return `${HARI[d.getDay()]} ${d.getDate()} ${BULAN[d.getMonth()].toLowerCase()} ${d.getFullYear()} pukul ${d.getHours()}:${menit}`;
}

function base64DataURLToArrayBuffer(dataURL) {
  const base64Regex = /^data:image\/(png|jpg|jpeg);base64,/;
  if (!base64Regex.test(dataURL)) {
    throw new Error("Data URL bukan base64 image yang valid");
  }
  const stringBase64 = dataURL.replace(base64Regex, "");
  return Buffer.from(stringBase64, "base64");
}

async function siapkanLogoMitra(relPath) {
  const fullPath = resolvePublicFilePath(relPath);
  if (!fullPath || !fs.existsSync(fullPath)) return null;

  try {
    const png = await sharp(fullPath)
      .rotate()
      .resize({
        width: 240,
        height: 240,
        fit: "inside",
        withoutEnlargement: true,
      })
      .png()
      .toBuffer();
    const meta = await sharp(png).metadata();
    const maxWidth = 90;
    const maxHeight = 90;
    const width = meta.width || maxWidth;
    const height = meta.height || maxHeight;
    const ratio = Math.min(maxWidth / width, maxHeight / height, 1);
    const dataUrl = `data:image/png;base64,${png.toString("base64")}`;
    ukuranLogoMitra.set(dataUrl, [
      Math.max(24, Math.round(width * ratio)),
      Math.max(24, Math.round(height * ratio)),
    ]);
    return dataUrl;
  } catch (err) {
    console.error("Gagal menyiapkan logo mitra:", err.message);
    return null;
  }
}

function pastikanPlaceholderLogoMitra(zip, punyaLogo) {
  const documentFile = zip.file("word/document.xml");
  if (!documentFile) return;

  let xml = documentFile.asText();
  const sudahAdaPlaceholder = xml.includes("{%logoMitra}");

  if (!sudahAdaPlaceholder) {
    xml = xml.replace(
      /<w:t(\s[^>]*)?>logo<\/w:t>/g,
      punyaLogo ? "<w:t$1>{%logoMitra}</w:t>" : "<w:t$1></w:t>",
    );
  }

  zip.file("word/document.xml", xml);
}

function createImageModule() {
  const imageOpts = {
    getImage(tagValue) {
      if (Buffer.isBuffer(tagValue)) return tagValue;
      if (typeof tagValue === "string" && tagValue.startsWith("data:image/")) {
        return base64DataURLToArrayBuffer(tagValue);
      }
      return PNG_KOSONG;
    },
    getSize(img, tagValue, tagName) {
      if (tagName === "logoMitra") {
        if (
          typeof tagValue === "string" &&
          tagValue.startsWith("data:image/")
        ) {
          return ukuranLogoMitra.get(tagValue) || [90, 90];
        }
        return [1, 1];
      }

      if (tagName === "foto") {
        try {
          const pageWidthPx = 600;
          const margin = 40;
          const targetWidthPx = pageWidthPx - margin;

          let buffer = null;
          if (Buffer.isBuffer(tagValue)) buffer = tagValue;
          else if (
            typeof tagValue === "string" &&
            tagValue.startsWith("data:image/")
          ) {
            const base64 = tagValue.split(",")[1];
            buffer = Buffer.from(base64, "base64");
          }

          if (buffer && sizeOf) {
            const dim = sizeOf(buffer);
            if (dim?.width && dim?.height) {
              const ratio = targetWidthPx / dim.width;
              return [targetWidthPx, Math.round(dim.height * ratio)];
            }
          }

          return [pageWidthPx - margin, 800];
        } catch (_) {
          return [560, 800];
        }
      }

      return [100, 100];
    },
  };

  return new ImageModule(imageOpts);
}

function buildSuratJalanRenderData(record) {
  return {
    nomorSurat: record.nomor || "-",
    tanggal: formatTanggalIndonesia(record.tanggal),
    namaMitra:
      [record.mitra?.jenisMitra?.jenis, record.mitra?.nama]
        .filter(Boolean)
        .join(" ") || "-",
    alamat: record.mitra?.alamat || "-",
    penanggungJawab: record.mitra?.penanggungJawab || "-",
    telepon: record.mitra?.kontak || "-",
    plat: record.transportir?.plat || "-",
    volume: String(record.volume ?? "-"),
    namaSupir: record.supir?.nama || "-",
    teleponSupir: record.supir?.nik || "-",
    tujuan:
      record.stasiunPengumpulMinyak?.nama ||
      record.daftarUnitKerja?.unitKerja ||
      "-",
    asalMinyak: record.asalMinyak
      ? [record.asalMinyak.nomor, record.asalMinyak.asal]
          .filter(Boolean)
          .join(" - ") || "-"
      : "-",
    jamDatang: formatTanggalJamIndonesia(record?.jamDatang),
    jamPergi: formatTanggalJamIndonesia(record?.jamPergi),
    jenisTransportir:
      record?.transportir?.jenisTransportir?.jenis ||
      record?.jenisTransportir?.jenis ||
      "-",
  };
}

async function buildSuratJalanDocxFromRecord(
  record,
  verifikasiCode,
  templatePath,
  req,
) {
  if (!templatePath || !fs.existsSync(templatePath)) {
    throw new Error(
      "Template surat jalan aktif tidak ditemukan. Unggah dan aktifkan template pada menu Template Dokumen KPBPN.",
    );
  }

  if (!verifikasiCode) {
    throw new Error("Kode verifikasi surat jalan tidak ditemukan");
  }

  const qrUrl = buildFrontendPathUrl(
    req,
    `/qr-surat-jalan/${verifikasiCode}`,
  );
  const logoPath = path.join(__dirname, "../public/surat-jalan/logoKPBPN.png");

  const qrDataUrl = await generateQrWithLogo(qrUrl, {
    sizePx: 400,
    logoPath,
    logoScale: 0.3,
  });

  ukuranLogoMitra.clear();
  const logoMitra = await siapkanLogoMitra(record.mitra?.logo);
  const logoKosongDataUrl = `data:image/png;base64,${PNG_KOSONG.toString("base64")}`;
  ukuranLogoMitra.set(logoKosongDataUrl, [1, 1]);

  const content = fs.readFileSync(templatePath, "binary");
  const zip = new PizZip(content);
  pastikanPlaceholderLogoMitra(zip, Boolean(logoMitra));
  const imageModule = createImageModule();
  const doc = new Docxtemplater(zip, {
    paragraphLoop: true,
    linebreaks: true,
    modules: [imageModule],
  });

  doc.render({
    ...buildSuratJalanRenderData(record),
    qrCode: qrDataUrl,
    logoMitra: logoMitra || logoKosongDataUrl,
  });

  return doc.getZip().generate({ type: "nodebuffer" });
}

function sanitizeDownloadFileName(name) {
  return String(name || "")
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

function getMonthNameFromDate(date) {
  const d = date ? new Date(date) : new Date();
  if (Number.isNaN(d.getTime())) return "-";
  return (BULAN[d.getMonth()] || "-").toUpperCase();
}

function buildSuratJalanDownloadBaseName(record) {
  const kodeAsal = String(record?.asalMinyak?.nomor || "").trim();
  const storedNomor = String(record?.nomor || "").trim();
  const storedHead = storedNomor.split(/[\\/]/)[0].trim();

  const nomorSurat =
    storedHead ||
    (kodeAsal
      ? `${kodeAsal}-draft-${record?.id || ""}`
      : String(record?.id || "surat-jalan"));

  const kodeMitra = String(record?.mitra?.kode || "").trim() || "KODE";
  const bulan = getMonthNameFromDate(record?.tanggal);

  return sanitizeDownloadFileName(
    `${nomorSurat}_${kodeMitra}_${bulan}_Surat Jalan Pengiriman Minyak Bumi`,
  );
}

module.exports = {
  buildSuratJalanDocxFromRecord,
  buildSuratJalanRenderData,
  buildSuratJalanDownloadBaseName,
  formatTanggalIndonesia,
  formatTanggalJamIndonesia,
};
