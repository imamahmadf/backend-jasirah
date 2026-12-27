require("./config");
const {
  initWaClient,
  getWaStatus,
  getQrFilePath,
} = require("./services/waServices");
const express = require("express");
const cors = require("cors");
const http = require("http");
const socketIo = require("socket.io");
const { join, dirname } = require("path");

const {
  perjalananRouter,
  pegawaiRouter,
  kwitansiRouter,
  dalamKotaRouter,
  rillRouter,
  userRouter,
  templateRouter,
  adminRouter,
  klasifikasiRouter,
  tujuanRouter,
  indukUnitKerjaRouter,
  pajakRouter,
  keuanganRouter,
  nomorSuratRouter,
  subKegiatanRouter,
  rekapRouter,
  sijakaRouter,
  notifikasiRouter,
  kendaraanRouter,
  usulanPegawaiRouter,
  persediaanRouter,
  laporanPersediaanRouter,
  rekapAsetRouter,
  suratPesananRouter,
  bangunanRouter,
  naikJenjangRouter,
  kwitGlobalRouter,
  verifikasiRouter,
  // perencanaanRouter,
  // capaianRouter,
  kendaraanDinasRouter,
  barjasRouter,
  // PJPLRouter,
  // atasanPJPLRouter,
  // perencanaanAdminRouter,
  // satuanIndikatorRouter,
  // indikatorRouter,
  templateBPDRouter,
  payrollRouter,
  mutasiPersediaanRouter,
  presensiRouter,
  pengeluaranRouter,
  mitraRouter,
  pengirimanRouter,
  tankiRouter,
  sumurMinyakRouter,
  stasiunPengumpulMinyakRouter,
  asalMinyakRouter,
  icpRouter,
  userKPBPNRouter,
  dashboardRouter,
  templateKPBPNRouter,
  stockOpnameTankiRouter,
  nomorSuratKPBPNRouter,
  laporanKPBPNRouter,
  asetRouter,
  pengajuanBarjasKpbpnRouter,
  HRDtesRouter,
} = require("./routers");

const PORT = process.env.PORT || 8000;
const app = express();

// BUAT HTTP SERVER UNTUK SOCKET.IO
const server = http.createServer(app);

// KONFIGURASI CORS
const allowedOrigins = process.env.WHITELISTED_DOMAIN
  ? process.env.WHITELISTED_DOMAIN.split(",").map((origin) => origin.trim())
  : [];

const corsOrigin = (origin, callback) => {
  if (!origin) return callback(null, true);
  if (allowedOrigins.length === 0 || allowedOrigins.includes("*")) {
    return callback(null, true);
  }
  if (allowedOrigins.includes(origin)) {
    return callback(null, true);
  }
  // Izinkan port localhost lain saat development (Vite bisa pakai port berbeda)
  if (
    process.env.NODE_ENV !== "production" &&
    /^http:\/\/localhost:\d+$/.test(origin)
  ) {
    return callback(null, true);
  }
  callback(new Error(`Origin ${origin} not allowed by CORS`));
};

// INISIALISASI SOCKET.IO DENGAN KONFIGURASI PRODUCTION
const io = socketIo(server, {
  cors: {
    origin: allowedOrigins.length > 0 ? allowedOrigins : "*",
    methods: ["GET", "POST"],
    credentials: true,
  },
  // Transport fallback: coba websocket dulu, jika gagal pakai polling
  transports: ["websocket", "polling"],
  // Allow upgrade dari polling ke websocket
  allowUpgrades: true,
  // Timeout untuk connection
  pingTimeout: 60000,
  pingInterval: 25000,
  // Handle proxy/load balancer di production
  // Jika menggunakan reverse proxy (nginx, cloudflare, dll)
  // Set ini ke true untuk trust proxy headers
  allowEIO3: true,
});

// SIMPAN io ke dalam app supaya bisa dipakai di controller
app.set("socketio", io);

// SIMPAN io secara global untuk bisa diakses dari model hooks (opsional)
global.socketIO = io;

const {
  getDashboardData,
  emitDashboardKPBPN,
} = require("./services/dashboardKPBPNService");

// LOGIC SOCKET
io.on("connection", (socket) => {
  console.log("✅ Client connected:", socket.id);

  socket.on("ping", () => {
    console.log("📡 Ping diterima dari client");
    socket.emit("pong");
  });

  socket.on("dashboard:subscribe", async () => {
    socket.join("dashboard:admin");
    try {
      const data = await getDashboardData();
      socket.emit("dashboard:kpbpn:data", data);
    } catch (err) {
      console.error("Error dashboard subscribe:", err);
      socket.emit("dashboard:kpbpn:error", { message: err.message });
    }
  });

  socket.on("dashboard:unsubscribe", () => {
    socket.leave("dashboard:admin");
  });

  socket.on("disconnect", () => {
    console.log("❌ Client disconnected:", socket.id);
  });
});

// ===========================
// MIDDLEWARE
app.use(
  cors({
    origin: corsOrigin,
    credentials: true,
    methods: ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    exposedHeaders: ["Content-Disposition"],
  }),
);

app.use(express.json({ limit: "20mb" }));
app.use(express.urlencoded({ extended: true, limit: "20mb" }));
app.use("/api", express.static(`${__dirname}/public`));

// ===========================
// ROUTES API
app.use("/api/perjalanan", perjalananRouter);
app.use("/api/pegawai", pegawaiRouter);
app.use("/api/kwitansi", kwitansiRouter);
app.use("/api/dalam-kota", dalamKotaRouter);
app.use("/api/rill", rillRouter);
app.use("/api/user", userRouter);
app.use("/api/template", templateRouter);
app.use("/api/admin", adminRouter);
app.use("/api/klasifikasi", klasifikasiRouter);
app.use("/api/tujuan", tujuanRouter);
app.use("/api/induk-unit-kerja", indukUnitKerjaRouter);
app.use("/api/pajak", pajakRouter);
app.use("/api/keuangan", keuanganRouter);
app.use("/api/nomor-surat", nomorSuratRouter);
app.use("/api/sub-kegiatan", subKegiatanRouter);
app.use("/api/sijaka", sijakaRouter);
app.use("/api/rekap", rekapRouter);
app.use("/api/notifikasi", notifikasiRouter);
app.use("/api/kendaraan", kendaraanRouter);
app.use("/api/usulan", usulanPegawaiRouter);
app.use("/api/persediaan", persediaanRouter);
app.use("/api/laporan-persediaan", laporanPersediaanRouter);
app.use("/api/rekap-aset", rekapAsetRouter);
app.use("/api/surat-pesanan", suratPesananRouter);
app.use("/api/bangunan", bangunanRouter);
app.use("/api/naik-jenjang", naikJenjangRouter);
app.use("/api/kwitansi-global", kwitGlobalRouter);
app.use("/api/verifikasi", verifikasiRouter);
// app.use("/api/perencanaan", perencanaanRouter);
// app.use("/api/capaian", capaianRouter);
app.use("/api/kendaraan-dinas", kendaraanDinasRouter);
app.use("/api/barjas", barjasRouter);
// app.use("/api/PJPL", PJPLRouter);
// app.use("/api/atasan-PJPL", atasanPJPLRouter);
// app.use("/api/admin-perencanaan", perencanaanAdminRouter);
// app.use("/api/satuan-indikator", satuanIndikatorRouter);
// app.use("/api/indikator", indikatorRouter);
app.use("/api/templateBPD", templateBPDRouter);
app.use("/api/payroll", payrollRouter);
app.use("/api/mutasi-persediaan", mutasiPersediaanRouter);
app.use("/api/presensi", presensiRouter);
app.use("/api/pengeluaran", pengeluaranRouter);
app.use("/api/aset", asetRouter);
app.use("/api/pengajuan-barjas", pengajuanBarjasKpbpnRouter);
app.use("/api/mitra", mitraRouter);
app.use("/api/pengiriman", pengirimanRouter);
app.use("/api/tanki", tankiRouter);
app.use("/api/sumur-minyak", sumurMinyakRouter);
app.use("/api/stasiun-pengumpul-minyak", stasiunPengumpulMinyakRouter);
app.use("/api/asal-minyak", asalMinyakRouter);
app.use("/api/icp", icpRouter);
app.use("/api/user-kpbpn", userKPBPNRouter);
app.use("/api/dashboard", dashboardRouter);
app.use("/api/template-kpbpn", templateKPBPNRouter);
app.use("/api/stock-opname", stockOpnameTankiRouter);
app.use("/api/nomor-surat-kpbpn", nomorSuratKPBPNRouter);
app.use("/api/laporan-kpbpn", laporanKPBPNRouter);
app.use("/api/HRDtes", HRDtesRouter);
app.get("/api", (req, res) => {
  res.send(`Hello, this is my API`);
});

app.get("/api/greetings", (req, res, next) => {
  res.status(200).json({
    message: "Hello, guys !",
  });
});

// Endpoint untuk mendapatkan konfigurasi Socket.IO (untuk frontend)
app.get("/api/socket-config", (req, res) => {
  const protocol = req.protocol; // http atau https
  const host = req.get("host"); // domain atau IP
  const socketUrl = `${protocol}://${host}`;

  res.status(200).json({
    socketUrl: socketUrl,
    message: "Gunakan URL ini untuk koneksi Socket.IO di frontend",
  });
});

app.get("/api/wa/status", (req, res) => {
  res.status(200).json(getWaStatus());
});

app.get("/api/wa/qr", (req, res) => {
  const qrPath = getQrFilePath();
  if (!qrPath) {
    const status = getWaStatus();
    if (status.ready) {
      return res.status(200).send("WhatsApp sudah terhubung.");
    }
    return res
      .status(404)
      .send(
        "QR belum tersedia. Tunggu beberapa detik lalu refresh halaman ini.",
      );
  }
  return res.sendFile(qrPath);
});

// ===========================
// ERROR HANDLING

app.use((req, res, next) => {
  if (req.path.includes("/api/")) {
    res.status(404).send("Not found !");
  } else {
    next();
  }
});

app.use((err, req, res, next) => {
  if (req.path.includes("/api/")) {
    console.error("Error : ", err.stack);

    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({
        error: "Ukuran dokumen terlalu besar. Maksimal 20 MB.",
      });
    }

    if (err.name === "MulterError") {
      return res.status(400).json({
        error: `Upload dokumen gagal: ${err.message}`,
      });
    }

    if (typeof err.message === "string" && err.message.startsWith("Invalid file type")) {
      return res.status(400).json({
        error: "Format dokumen tidak didukung. Gunakan PDF, DOC, DOCX, JPG, atau PNG.",
      });
    }

    return res.status(500).json({ error: "Terjadi kesalahan pada server." });
  } else {
    next();
  }
});

// ===========================
// INISIALISASI WHATSAPP
initWaClient();

// ===========================
// MULAIKAN SERVER
server.listen(PORT, (err) => {
  if (err) {
    console.log(`❌ ERROR: ${err}`);
  } else {
    console.log(`✅ APP RUNNING at ${PORT}`);
  }
});
