import pool from "../lib/db.js";

import { getSessionToken, hashSessionToken } from "./session.js";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({
      success: false,
      message: "Method not allowed.",
    });
  }

  try {
    const token = getSessionToken(req);

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Session tidak ditemukan.",
      });
    }

    const tokenHash = hashSessionToken(token);

    const result = await pool.query(
      `
      SELECT
        u.id,
        u.employee_id,
        u.name,
        u.role,
        u.is_active,
        u.must_change_password,
        u.last_login_at
      FROM user_sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1
        AND s.expires_at > NOW()
        AND s.revoked_at IS NULL
        AND u.is_active = TRUE
      LIMIT 1
      `,
      [tokenHash],
    );

    if (result.rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: "Session tidak valid atau sudah berakhir.",
      });
    }

    return res.status(200).json({
      success: true,
      user: result.rows[0],
    });
  } catch (error) {
    console.error("Auth me API error:", error);

    return res.status(500).json({
      success: false,
      message: "Gagal memeriksa session.",
    });
  }
}
