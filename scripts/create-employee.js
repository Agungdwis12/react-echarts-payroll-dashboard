import dotenv from "dotenv";
import pg from "pg";
import bcrypt from "bcryptjs";
import fs from "fs";

dotenv.config();

const { Pool } = pg;

const ca = fs.readFileSync("./server/ca.pem", "utf8");

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  ssl: {
    ca,
    rejectUnauthorized: true,
  },
});

const employees = [
  { nik: "DUMMY001", name: "Andi Pratama", performanceId: 1 },
  { nik: "DUMMY002", name: "Siti Rahma", performanceId: 2 },
  { nik: "DUMMY003", name: "Budi Santoso", performanceId: 3 },
  { nik: "DUMMY004", name: "Dewi Lestari", performanceId: 4 },
  { nik: "DUMMY005", name: "Rizky Maulana", performanceId: 5 },
  { nik: "DUMMY006", name: "Ayu Wulandari", performanceId: 6 },
  { nik: "DUMMY007", name: "Hendra Gunawan", performanceId: 7 },
  { nik: "DUMMY008", name: "Maya Putri", performanceId: 8 },
];

const TEMP_PASSWORD = "Payroll@123";

async function main() {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const passwordHash = await bcrypt.hash(TEMP_PASSWORD, 12);

    for (const employee of employees) {
      const master = await client.query(
        `SELECT employee_id, employee_name
         FROM performance_employee_photos
         WHERE employee_id = $1
           AND nik = $2`,
        [employee.performanceId, employee.nik],
      );

      if (master.rowCount !== 1) {
        throw new Error(`Master karyawan tidak cocok: ${employee.nik}`);
      }

      if (master.rows[0].employee_name.trim().toLowerCase() !== employee.name.toLowerCase()) {
        throw new Error(`Nama tidak cocok untuk ${employee.nik}`);
      }

      await client.query(
        `INSERT INTO users (
          employee_id,
          name,
          password_hash,
          role,
          is_active,
          must_change_password,
          performance_employee_id
        )
        VALUES ($1, $2, $3, 'employee', TRUE, TRUE, $4)`,
        [employee.nik, employee.name, passwordHash, employee.performanceId],
      );

      console.log(`Created: ${employee.nik} - ${employee.name}`);
    }

    await client.query("COMMIT");

    console.log("\n8 akun employee berhasil dibuat.");
    console.log(`Password sementara: ${TEMP_PASSWORD}`);
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Gagal membuat akun:", error.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch(async (error) => {
  console.error(error);
  await pool.end();
  process.exitCode = 1;
});
