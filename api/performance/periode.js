import pg from "pg";

const { Pool } = pg;

pg.types.setTypeParser(1082, (value) => value);

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  ssl: {
    ca: process.env.DB_CA,
    rejectUnauthorized: true,
  },
  max: 3,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

pool.on("error", (error) => {
  console.error("Performance period pool error:", error);
});

export default async function handler(req, res) {
  try {
    if (req.method === "GET") {
      const result = await pool.query(`
        SELECT
          period_id,
          month_number,
          period_month,
          status,
          created_at,
          updated_at
        FROM performance_periods
        WHERE status = 'active'
        ORDER BY period_month ASC
      `);

      return res.status(200).json({
        success: true,
        total: result.rows.length,
        data: result.rows,
      });
    }

    if (req.method === "POST") {
      const { period } = req.body ?? {};

      if (typeof period !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) {
        return res.status(400).json({
          success: false,
          message: "Invalid period. Use YYYY-MM format.",
        });
      }

      const result = await pool.query(
        `INSERT INTO performance_periods (period_month, status)
         VALUES ($1::DATE, 'active')
         ON CONFLICT (period_month) DO NOTHING
         RETURNING period_id, month_number, period_month, status,
                   created_at, updated_at`,
        [`${period}-01`],
      );

      if (result.rowCount === 0) {
        return res.status(409).json({
          success: false,
          message: "This performance period already exists.",
        });
      }

      return res.status(201).json({
        success: true,
        message: "Performance period created successfully.",
        data: result.rows[0],
      });
    }

    res.setHeader("Allow", ["GET", "POST"]);

    return res.status(405).json({
      success: false,
      message: "Method not allowed.",
    });
  } catch (error) {
    console.error("Performance period API error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to process performance period.",
      error: error.message,
      code: error.code,
    });
  }
}
