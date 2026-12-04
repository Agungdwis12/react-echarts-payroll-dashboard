import pg from "pg";
import fs from "fs";
import path from "path";

const { Pool } = pg;
pg.types.setTypeParser(1082, (value) => value);

const caPath = path.join(process.cwd(), "server", "ca.pem");

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  ssl: {
    ca: fs.readFileSync(caPath, "utf8"),
    rejectUnauthorized: true,
  },
  max: 3,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

export async function GET(request) {
  try {
    const result = await pool.query(`
      SELECT period_id, month_number, period_month, status,
             created_at, updated_at
      FROM performance_periods
      WHERE status = 'active'
      ORDER BY period_month ASC
    `);

    return Response.json({
      success: true,
      total: result.rows.length,
      data: result.rows,
    });
  } catch (error) {
    console.error("Performance period GET error:", error);
    return Response.json(
      {
        success: false,
        message: "Failed to fetch performance period data",
        error: error.message,
        code: error.code,
      },
      { status: 500 },
    );
  }
}

export async function POST(request) {
  try {
    const { period } = await request.json();

    if (typeof period !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) {
      return Response.json(
        {
          success: false,
          message: "Invalid period. Use YYYY-MM format.",
        },
        { status: 400 },
      );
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
      return Response.json(
        {
          success: false,
          message: "This performance period already exists.",
        },
        { status: 409 },
      );
    }

    return Response.json(
      {
        success: true,
        message: "Performance period created successfully.",
        data: result.rows[0],
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Performance period POST error:", error);
    return Response.json(
      {
        success: false,
        message: "Failed to create performance period.",
        error: error.message,
        code: error.code,
      },
      { status: 500 },
    );
  }
}
