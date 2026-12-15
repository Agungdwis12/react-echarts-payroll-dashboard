import "dotenv/config";
import pg from "pg";
import bcrypt from "bcryptjs";
import fs from "node:fs";
import readline from "node:readline/promises";
import { stdin, stdout } from "node:process";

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

async function askHidden(question) {
  if (!stdin.isTTY || typeof stdin.setRawMode !== "function") {
    const rl = readline.createInterface({ input: stdin, output: stdout });
    const answer = await rl.question(question);
    rl.close();
    return answer;
  }

  return new Promise((resolve) => {
    let answer = "";

    stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");

    const onData = (key) => {
      if (key === "\u0003") {
        stdin.setRawMode(false);
        stdin.pause();
        stdout.write("\n");
        process.exit(1);
      }

      if (key === "\r" || key === "\n") {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener("data", onData);
        stdout.write("\n");
        resolve(answer);
        return;
      }

      if (key === "\u007f" || key === "\b") {
        answer = answer.slice(0, -1);
        return;
      }

      if (key >= " ") {
        answer += key;
      }
    };

    stdin.on("data", onData);
  });
}

async function main() {
  const rl = readline.createInterface({ input: stdin, output: stdout });

  const employeeId = (await rl.question("Employee ID admin: ")).trim();

  const name = (await rl.question("Nama admin: ")).trim();

  rl.close();

  const password = await askHidden("Password admin (minimal 12 karakter): ");

  if (!employeeId || !name || !password) {
    throw new Error("Employee ID, nama, dan password wajib diisi.");
  }

  if (password.length < 12) {
    throw new Error("Password minimal harus 12 karakter.");
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const result = await pool.query(
    `
    INSERT INTO users (
      employee_id,
      name,
      password_hash,
      role,
      is_active,
      must_change_password
    )
    VALUES ($1, $2, $3, 'admin', TRUE, FALSE)
    RETURNING id, employee_id, name, role, is_active
    `,
    [employeeId, name, passwordHash],
  );

  console.log("\nAkun admin berhasil dibuat:");
  console.table(result.rows);
}

main()
  .catch((error) => {
    if (error.code === "23505") {
      console.error("Employee ID tersebut sudah terdaftar.");
    } else {
      console.error("Gagal membuat akun admin:", error.message);
    }

    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
