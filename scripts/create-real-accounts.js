import "dotenv/config";
import pg from "pg";
import bcrypt from "bcryptjs";
import fs from "node:fs";

const { Pool } = pg;

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  ssl: {
    ca: fs.readFileSync("./server/ca.pem", "utf8"),
    rejectUnauthorized: true,
  },
  max: 1,
  connectionTimeoutMillis: 10000,
});

// ======================================
// KONFIGURASI AKUN
// ======================================

const TEMPORARY_PASSWORD = "hayoo ngapain";

const ADMIN_NIPS = {
  91231: "SUTRISNI SUPARYATI",
  "091252": "ERNI RUSDANI",
  "081180": "ERWITA AGUSTIN",
  211541: "ERVINA BAHARUDDIN",
};

// ======================================
// CSV HELPER
// ======================================

function escapeCsv(value) {
  return `"${String(value).replace(/"/g, '""')}"`;
}

// ======================================
// MAIN PROCESS
// ======================================

async function main() {
  const client = await pool.connect();

  try {
    // Validasi password sementara
    if (!TEMPORARY_PASSWORD || TEMPORARY_PASSWORD.length < 12) {
      throw new Error("Password sementara minimal 12 karakter.");
    }

    await client.query("BEGIN");

    // 1. Pastikan tabel users masih kosong
    const userCount = await client.query("SELECT COUNT(*)::int AS total FROM users");

    if (userCount.rows[0].total !== 0) {
      throw new Error("Tabel users tidak kosong. Proses dibatalkan demi keamanan.");
    }

    // 2. Ambil seluruh profil karyawan
    const result = await client.query(`
      SELECT
        employee_id,
        employee_name,
        nip
      FROM performance_employee_photos
      ORDER BY employee_id
    `);

    const employees = result.rows;

    if (employees.length !== 21) {
      throw new Error(`Jumlah profil harus 21, tetapi ditemukan ${employees.length}.`);
    }

    // 3. Validasi NIP
    const nips = employees.map((e) => e.nip?.trim());

    if (nips.some((nip) => !nip)) {
      throw new Error("Ada profil yang belum memiliki NIP.");
    }

    if (new Set(nips).size !== nips.length) {
      throw new Error("Ditemukan NIP duplikat.");
    }

    // 4. Validasi empat admin
    for (const [nip, expectedName] of Object.entries(ADMIN_NIPS)) {
      const employee = employees.find((e) => e.nip?.trim() === nip);

      if (!employee || employee.employee_name.trim().toUpperCase() !== expectedName) {
        throw new Error(`Data admin ${expectedName} dengan NIP ${nip} tidak sesuai.`);
      }
    }

    // 5. Pastikan seluruh profil memiliki employee_id unik
    const employeeIds = employees.map((e) => e.employee_id);

    if (new Set(employeeIds).size !== employees.length) {
      throw new Error("Ditemukan employee_id duplikat.");
    }

    const credentials = [];

    // 6. Buat akun untuk seluruh karyawan
    for (const employee of employees) {
      const nip = employee.nip.trim();

      const role = Object.hasOwn(ADMIN_NIPS, nip) ? "admin" : "employee";

      // Hash password menggunakan bcrypt
      const passwordHash = await bcrypt.hash(TEMPORARY_PASSWORD, 12);

      await client.query(
        `
        INSERT INTO users (
          employee_id,
          name,
          password_hash,
          role,
          is_active,
          must_change_password,
          performance_employee_id
        )
        VALUES ($1, $2, $3, $4, TRUE, TRUE, $5)
        `,
        [nip, employee.employee_name, passwordHash, role, employee.employee_id],
      );

      credentials.push({
        nip,
        name: employee.employee_name,
        role,
        temporaryPassword: TEMPORARY_PASSWORD,
      });
    }

    // 7. Simpan kredensial sementara ke CSV
    const csv = ["username,name,role,temporary_password", ...credentials.map((item) => [item.nip, item.name, item.role, item.temporaryPassword].map(escapeCsv).join(","))].join("\n");

    const filePath = "./temporary-credentials.csv";

    // flag wx mencegah file lama tertimpa
    fs.writeFileSync(filePath, csv, {
      encoding: "utf8",
      mode: 0o600,
      flag: "wx",
    });

    // 8. Commit transaksi
    await client.query("COMMIT");

    // 9. Tampilkan hasil
    const adminCount = credentials.filter((item) => item.role === "admin").length;

    const employeeCount = credentials.filter((item) => item.role === "employee").length;

    console.log("\n================================");
    console.log("21 AKUN BERHASIL DIBUAT");
    console.log("================================");
    console.log(`Total akun     : ${credentials.length}`);
    console.log(`Admin          : ${adminCount}`);
    console.log(`Employee       : ${employeeCount}`);
    console.log("Username       : NIP masing-masing");
    console.log("Password       : hayoo");
    console.log("Hash           : bcrypt (12 rounds)");
    console.log("Status akun    : Active");
    console.log("Ganti password : Wajib saat login pertama");
    console.log(`File CSV       : ${filePath}`);
    console.log("================================\n");

    console.table(
      credentials.map(({ nip, name, role }) => ({
        NIP: nip,
        Nama: name,
        Role: role,
      })),
    );

    console.log("\nSimpan file kredensial dengan aman dan bagikan secara pribadi.");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

// ======================================
// EXECUTION
// ======================================

main()
  .catch((error) => {
    if (error.code === "23505") {
      console.error("NIP atau akun sudah terdaftar.");
    } else {
      console.error("Gagal membuat akun:", error.message);
    }

    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
