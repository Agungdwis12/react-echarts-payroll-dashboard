import pg from "pg";

const { Pool } = pg;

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
});

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({
      success: false,
      message: "Method not allowed",
    });
  }

  try {
    const { unit_id } = req.query;

    const result = await pool.query(
      `
      SELECT
        e.employee_id,
        e.employee_name,
        e.position,
        e.image_url,
        e.unit_id,
        u.unit_name
      FROM performance_employee_photos e
      LEFT JOIN performance_units u
        ON e.unit_id = u.id
      WHERE
        ($1::INTEGER IS NULL OR e.unit_id = $1::INTEGER)
        AND u.is_active = TRUE
      ORDER BY e.employee_name ASC
      `,
      [unit_id ? Number(unit_id) : null],
    );

    return res.status(200).json({
      success: true,
      total: result.rows.length,
      data: result.rows,
    });
  } catch (error) {
    console.error("Performance employees API error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch performance employees",
      error: error.message,
      code: error.code,
    });
  }
}
