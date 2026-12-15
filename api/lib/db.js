import pg from "pg";

const { Pool } = pg;

// Gunakan kembali pool ketika Vercel memakai ulang instance function.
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
    max: 2,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  });

if (process.env.NODE_ENV !== "production") {
  globalForPg.__authPool = pool;
}

pool.on("error", (error) => {
  console.error("Authentication database pool error:", error);
});

export default pool;
