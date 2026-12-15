import pool from "../lib/db.js";

import { getSessionToken, hashSessionToken, clearSessionCookie } from "./session.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({
      success: false,
      message: "Method not allowed.",
    });
  }

  try {
    const token = getSessionToken(req);

    if (token) {
      const tokenHash = hashSessionToken(token);

      await pool.query(
        `
        UPDATE user_sessions
        SET revoked_at = NOW()
        WHERE token_hash = $1
          AND revoked_at IS NULL
        `,
        [tokenHash],
      );
    }

    clearSessionCookie(req, res);

    return res.status(200).json({
      success: true,
      message: "Logout berhasil.",
    });
  } catch (error) {
    console.error("Logout API error:", error);

    // Cookie tetap dihapus dari browser.
    clearSessionCookie(req, res);

    return res.status(500).json({
      success: false,
      message: "Terjadi kesalahan saat logout.",
    });
  }
}
