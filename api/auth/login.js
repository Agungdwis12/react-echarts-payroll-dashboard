import bcrypt from "bcryptjs";
import pool from "../lib/db.js";

import { createSessionToken, hashSessionToken, setSessionCookie, SESSION_DURATION_SECONDS } from "./session.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({
      success: false,
      message: "Method not allowed.",
    });
  }

  try {
    const { employee_id, password } = req.body || {};

    if (typeof employee_id !== "string" || typeof password !== "string" || !employee_id.trim() || !password) {
      return res.status(400).json({
        success: false,
        message: "Employee ID dan password wajib diisi.",
      });
    }

    const result = await pool.query(
      `
      SELECT
        id,
        employee_id,
        name,
        password_hash,
        role,
        is_active,
        must_change_password
      FROM users
      WHERE employee_id = $1
      LIMIT 1
      `,
      [employee_id.trim()],
    );

    const user = result.rows[0];

    // Gunakan pesan yang sama untuk akun tidak ditemukan
    // dan password yang salah.
    if (!user || !user.is_active) {
      return res.status(401).json({
        success: false,
        message: "Employee ID atau password salah.",
      });
    }

    const passwordValid = await bcrypt.compare(password, user.password_hash);

    if (!passwordValid) {
      return res.status(401).json({
        success: false,
        message: "Employee ID atau password salah.",
      });
    }

    if (!["admin", "employee"].includes(user.role)) {
      return res.status(403).json({
        success: false,
        message: "Role akun tidak valid.",
      });
    }

    const token = createSessionToken();
    const tokenHash = hashSessionToken(token);

    await pool.query(
      `
      INSERT INTO user_sessions (
        user_id,
        token_hash,
        expires_at
      )
      VALUES (
        $1,
        $2,
        NOW() + ($3 * INTERVAL '1 second')
      )
      `,
      [user.id, tokenHash, SESSION_DURATION_SECONDS],
    );

    await pool.query(
      `
      UPDATE users
      SET last_login_at = NOW(),
          updated_at = NOW()
      WHERE id = $1
      `,
      [user.id],
    );

    setSessionCookie(req, res, token);

    return res.status(200).json({
      success: true,
      message: "Login berhasil.",
      user: {
        id: user.id,
        employee_id: user.employee_id,
        name: user.name,
        role: user.role,
        is_active: user.is_active,
        must_change_password: user.must_change_password,
        last_login_at: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error("Login API error:", error);

    return res.status(500).json({
      success: false,
      message: "Terjadi kesalahan saat login.",
    });
  }
}
