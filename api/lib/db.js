import pg from "pg";

const { Pool } = pg;

// Reuse pool pada instance Vercel yang sama.
const globalForPg = globalThis;

const pool =
  globalForPg.__authPool ||
  new Pool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,

    ssl: {
      ca: process.env.DB_CA,
      rejectUnauthorized: true,
    },

    // Maksimal 2 koneksi per instance
    max: 2,

    // Tidak mempertahankan koneksi idle terlalu lama
    idleTimeoutMillis: 1000,

    // Timeout koneksi
    connectionTimeoutMillis: 5000,

    // Tidak ada koneksi minimum yang dipertahankan
    min: 0,
  });

// Simpan pool agar bisa digunakan kembali
globalForPg.__authPool = pool;

pool.on("error", (error) => {
  console.error("Authentication database pool error:", error);
});

export default pool;
