import express from "express";
import cors from "cors";
import pg from "pg";
import dotenv from "dotenv";
import fs from "fs";
import bcrypt from "bcryptjs";
import crypto from "crypto";


dotenv.config();

const { Pool } = pg;
// Format PostgreSQL DATE agar tetap YYYY-MM-DD
pg.types.setTypeParser(1082, (value) => value);

const app = express();


const corsOptions = {
  origin: ["http://localhost:5173", "http://127.0.0.1:5173"],
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "Accept"],
};

app.use(cors(corsOptions));
app.use(express.json());


const ca = fs.readFileSync("./server/ca.pem", "utf8");

console.log("CA loaded:", ca.length, "characters");

// =========================================================
// DATABASE POOL
// =========================================================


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

  // Maksimal 3 koneksi per instance Node.js
  max: 3,

  // Tidak mempertahankan koneksi minimum
  min: 0,

  // Tutup koneksi 1 detik setelah tidak digunakan
  idleTimeoutMillis: 1000,

  // Jika database tidak tersedia, jangan menunggu terlalu lama
  connectionTimeoutMillis: 5000,
});

pool.on("error", (error) => {
  console.error("Unexpected PostgreSQL pool error:", error);
});


// =========================================================
// AUTHENTICATION HELPERS
// =========================================================

const AUTH_COOKIE_NAME = "payroll_session";
const SESSION_DURATION_SECONDS = 8 * 60 * 60;

const createSessionToken = () => {
  return crypto.randomBytes(32).toString("hex");
};

const hashSessionToken = (token) => {
  return crypto.createHash("sha256").update(token).digest("hex");
};

const getSessionToken = (req) => {
  const cookieHeader = req.headers.cookie || "";

  const cookies = Object.fromEntries(
    cookieHeader.split(";").map((cookie) => {
      const separatorIndex = cookie.indexOf("=");

      if (separatorIndex === -1) return ["", ""];

      const name = cookie.slice(0, separatorIndex).trim();
      const value = cookie.slice(separatorIndex + 1).trim();

      return [name, value];
    })
  );

  return cookies[AUTH_COOKIE_NAME] || null;
};

const setSessionCookie = (req, res, token) => {
  const isProduction = process.env.NODE_ENV === "production";

  const cookieOptions = [
    `${AUTH_COOKIE_NAME}=${token}`,
    `Max-Age=${SESSION_DURATION_SECONDS}`,
    "HttpOnly",
    "Path=/",
    "SameSite=Lax",
  ];

  if (
    isProduction ||
    req.headers["x-forwarded-proto"] === "https"
  ) {
    cookieOptions.push("Secure");
  }

  res.setHeader("Set-Cookie", cookieOptions.join("; "));
};

const clearSessionCookie = (req, res) => {
  const cookieOptions = [
    `${AUTH_COOKIE_NAME}=`,
    "Max-Age=0",
    "Expires=Thu, 01 Jan 1970 00:00:00 GMT",
    "HttpOnly",
    "Path=/",
    "SameSite=Lax",
  ];

  if (
    process.env.NODE_ENV === "production" ||
    req.headers["x-forwarded-proto"] === "https"
  ) {
    cookieOptions.push("Secure");
  }

  res.setHeader("Set-Cookie", cookieOptions.join("; "));
};


/* =========================================================
   AUTHENTICATION & AUTHORIZATION MIDDLEWARE
========================================================= */

// Memastikan user sudah login dan session masih valid
const authenticateUser = async (req, res, next) => {
  try {
    const token = getSessionToken(req);

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized. Silakan login terlebih dahulu.",
      });
    }

    const tokenHash = hashSessionToken(token);

    const result = await pool.query(
      `
      SELECT
        u.id,
        u.employee_id,
        u.performance_employee_id,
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

    // Identitas user berasal dari database,
    // bukan dari request frontend.
    req.user = {
      ...result.rows[0],
      role: String(result.rows[0].role || "")
        .trim()
        .toLowerCase(),
      performance_employee_id: result.rows[0].performance_employee_id == null ? null : Number(result.rows[0].performance_employee_id),
    };

    console.log("AUTHENTICATED USER:", {
      employee_id: req.user.employee_id,
      role: req.user.role,
      performance_employee_id: req.user.performance_employee_id,
    });

    next();
  } catch (error) {
    console.error("Authentication middleware error:", error);

    return res.status(500).json({
      success: false,
      message: "Gagal memvalidasi autentikasi.",
    });
  }
};


// Memeriksa role user
const authorizeRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized. Silakan login.",
      });
    }

    const userRole = String(req.user.role || "")
      .trim()
      .toLowerCase();

    const normalizedAllowedRoles = allowedRoles.map((role) => String(role).trim().toLowerCase());

    if (!normalizedAllowedRoles.includes(userRole)) {
      console.error("ROLE ACCESS DENIED:", {
        employee_id: req.user.employee_id,
        user_role: userRole,
        allowed_roles: normalizedAllowedRoles,
      });

      return res.status(403).json({
        success: false,
        message: "Forbidden. Kamu tidak memiliki akses.",
      });
    }

    next();
  };
};



// =========================================================
// AUTHENTICATION API
// =========================================================

// LOGIN
app.post("/api/auth/login", async (req, res) => {
  try {
    const { employee_id, password } = req.body || {};

    if (
      typeof employee_id !== "string" ||
      typeof password !== "string" ||
      !employee_id.trim() ||
      !password
    ) {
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
      [employee_id.trim()]
    );

    const user = result.rows[0];

    if (!user || !user.is_active) {
      return res.status(401).json({
        success: false,
        message: "Employee ID atau password salah.",
      });
    }

    const passwordValid = await bcrypt.compare(
      password,
      user.password_hash
    );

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
      [user.id, tokenHash, SESSION_DURATION_SECONDS]
    );

    await pool.query(
      `
      UPDATE users
      SET last_login_at = NOW(),
          updated_at = NOW()
      WHERE id = $1
      `,
      [user.id]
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
});

// CHECK CURRENT SESSION
app.get("/api/auth/me", async (req, res) => {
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
        u.performance_employee_id,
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
});

// LOGOUT
app.post("/api/auth/logout", async (req, res) => {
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
        [tokenHash]
      );
    }

    clearSessionCookie(req, res);

    return res.status(200).json({
      success: true,
      message: "Logout berhasil.",
    });
  } catch (error) {
    console.error("Logout API error:", error);

    clearSessionCookie(req, res);

    return res.status(500).json({
      success: false,
      message: "Terjadi kesalahan saat logout.",
    });
  }
});


// =========================================================
// EMPLOYEE MY PERFORMANCE
// =========================================================

app.get(
  "/api/employee/my-performance",
  authenticateUser,
  authorizeRole("employee"),
  async (req, res) => {
    try {
      const performanceEmployeeId = Number(
        req.user.performance_employee_id
      );

      if (
        !Number.isInteger(performanceEmployeeId) ||
        performanceEmployeeId <= 0
      ) {
        return res.status(403).json({
          success: false,
          message: "Akun belum terhubung dengan data karyawan.",
        });
      }

      const [personalResult, topThreeResult, totalResult] =
        await Promise.all([
          // Data performance milik karyawan yang login
          pool.query(
            `
              SELECT
                v.*,
                p.employee_id,
                p.image_url
              FROM vw_performance_assessment v
              JOIN performance_employee_photos p
                ON LOWER(TRIM(v.employee_name)) =
                   LOWER(TRIM(p.employee_name))
              WHERE p.employee_id = $1
              ORDER BY v.period_month ASC
            `,
            [performanceEmployeeId]
          ),

          // Top 3 seluruh karyawan untuk setiap periode
          pool.query(`
            WITH ranked_employees AS (
              SELECT
                v.*,
                p.employee_id,
                p.image_url,
                ROW_NUMBER() OVER (
                  PARTITION BY v.period_month
                  ORDER BY
                    v.final_score DESC,
                    v.employee_name ASC
                ) AS top_position
              FROM vw_performance_assessment v
              LEFT JOIN performance_employee_photos p
                ON LOWER(TRIM(v.employee_name)) =
                   LOWER(TRIM(p.employee_name))
            )
            SELECT *
            FROM ranked_employees
            WHERE top_position <= 3
            ORDER BY period_month ASC, top_position ASC
          `),

          // Total karyawan yang memiliki penilaian per periode
          pool.query(`
            SELECT
              period_month,
              COUNT(*)::INTEGER AS total_employees
            FROM vw_performance_assessment
            GROUP BY period_month
            ORDER BY period_month ASC
          `),
        ]);

      const periods = [
        ...new Set(
          personalResult.rows.map((row) =>
            String(row.period_month).slice(0, 7)
          )
        ),
      ].sort();

      const topThreeByPeriod = {};

      for (const row of topThreeResult.rows) {
        const period = String(row.period_month).slice(0, 7);

        if (!topThreeByPeriod[period]) {
          topThreeByPeriod[period] = [];
        }

        topThreeByPeriod[period].push(row);
      }

      const totalByPeriod = {};

      for (const row of totalResult.rows) {
        const period = String(row.period_month).slice(0, 7);
        totalByPeriod[period] = Number(row.total_employees);
      }

      return res.status(200).json({
        success: true,
        personal: personalResult.rows,
        periods,
        topThreeByPeriod,
        totalByPeriod,
      });
    } catch (error) {
      console.error("Employee My Performance API error:", error);

      return res.status(500).json({
        success: false,
        message: "Gagal mengambil data My Performance.",
        error: error.message,
      });
    }
  }
);


/* =========================================================
   CHANGE PASSWORD - ADMIN & EMPLOYEE
========================================================= */

app.post(
  "/api/auth/change-password",
  authenticateUser,
  authorizeRole("admin", "employee"),
  async (req, res) => {
    try {
      const {
        currentPassword,
        newPassword,
        confirmPassword,
      } = req.body || {};

      // Validasi input
      if (!currentPassword || !newPassword || !confirmPassword) {
        return res.status(400).json({
          success: false,
          message: "Semua field password wajib diisi.",
        });
      }

      // Validasi panjang password baru
      if (typeof newPassword !== "string" || newPassword.length < 8) {
        return res.status(400).json({
          success: false,
          message: "Password baru minimal 8 karakter.",
        });
      }

      // Validasi konfirmasi password
      if (newPassword !== confirmPassword) {
        return res.status(400).json({
          success: false,
          message: "Konfirmasi password tidak cocok.",
        });
      }

      // Password baru harus berbeda dari password lama
      if (currentPassword === newPassword) {
        return res.status(400).json({
          success: false,
          message: "Password baru harus berbeda dari password lama.",
        });
      }

      // Ambil password hash berdasarkan user yang login
      const userResult = await pool.query(
        `
        SELECT id, password_hash
        FROM users
        WHERE id = $1
          AND is_active = TRUE
        LIMIT 1
        `,
        [req.user.id]
      );

      if (userResult.rows.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Akun pengguna tidak ditemukan.",
        });
      }

      const user = userResult.rows[0];

      // Validasi password lama
      const passwordValid = await bcrypt.compare(
        currentPassword,
        user.password_hash
      );

      if (!passwordValid) {
        return res.status(400).json({
          success: false,
          message: "Password lama yang kamu masukkan salah.",
        });
      }

      // Hash password baru
      const newPasswordHash = await bcrypt.hash(newPassword, 12);

      // Simpan password baru
      await pool.query(
        `
        UPDATE users
        SET password_hash = $1,
            must_change_password = FALSE,
            updated_at = NOW()
        WHERE id = $2
        `,
        [newPasswordHash, req.user.id]
      );

      return res.status(200).json({
        success: true,
        message: "Password berhasil diperbarui.",
      });

    } catch (error) {
      console.error("Change Password API error:", error);

      return res.status(500).json({
        success: false,
        message: "Terjadi kesalahan saat mengubah password.",
      });
    }
  }
);


/* =========================================================
   PROTECT ALL EXISTING DASHBOARD APIs
========================================================= */

// Semua endpoint API setelah bagian ini wajib login.
// Seluruh endpoint yang sudah ada saat ini hanya untuk admin.
app.use("/api", authenticateUser, authorizeRole("admin"));



// =========================================================
// TEST DATABASE
// =========================================================

app.get("/api/test-db", async (req, res) => {
  try {
    const result = await pool.query("SELECT NOW()");

    res.json({
      success: true,
      message: "Connected to Aiven PostgreSQL",
      time: result.rows[0].now,
    });
  } catch (error) {
    console.error("Database connection error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to connect to database",
      error: error.message,
      code: error.code,
    });
  }
});

// =========================================================
// MASTER DETAIL DIVISI / PAYROLL
// =========================================================

app.get("/api/master-detail-divisi", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        id,
        periode_bulan,
        divisi,
        departemen,
        layanan,
        jumlah_transaksi,
        sdm_diproses,
        sla_tercapai,
        total_thp,
        unit,
        created_at
      FROM master_detail_divisi
      ORDER BY periode_bulan DESC, id DESC
    `);

    res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error("Payroll API error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch payroll data",
      error: error.message,
      code: error.code,
    });
  }
});

// =========================================================
// MASTER BAPP BULANAN
// =========================================================

app.get("/api/master-bapp-bulanan", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        id,
        periode_bulan,
        status_bapp,
        jumlah_bapp,
        nominal,
        unit,
        created_at
      FROM master_bapp_bulanan
      ORDER BY periode_bulan DESC, id DESC
    `);

    res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error("Master BAPP Bulanan API error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch master BAPP bulanan data",
      error: error.message,
      code: error.code,
    });
  }
});

// =========================================================
// MASTER DETAIL BAPP
// =========================================================

app.get("/api/master-detail-bapp", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        id,
        periode_bulan,
        divisi,
        departemen,
        layanan,
        status,
        revenue,
        unit,
        keterangan,
        text,
        created_at
      FROM master_detail_bapp
      ORDER BY periode_bulan DESC, id DESC
    `);

    res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error("Master Detail BAPP API error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch master detail BAPP data",
      error: error.message,
      code: error.code,
    });
  }
});

// =========================================================
// GPM
// =========================================================

app.get("/api/gpm", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        id,
        periode_bulan,
        revenue_payroll_bapp,
        cost_payroll
      FROM gpm
      ORDER BY periode_bulan ASC
    `);

    res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error("GPM API error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch GPM data",
      error: error.message,
      code: error.code,
    });
  }
});

// =========================================================
// TARGET
// =========================================================

app.get("/api/target", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        id,
        periode_bulan,
        nominal_target_sustain,
        nominal_target_scaling,
        realisasi_sustain,
        realisasi_scaling
      FROM target
      ORDER BY periode_bulan ASC
    `);

    res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error("Target API error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch target data",
      error: error.message,
      code: error.code,
    });
  }
});

// =========================================================
// DETAIL COST
// =========================================================

app.get("/api/detail-cost", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        periode_bulan,
        beban_jarkom,
        beban_jasnaker,
        beban_kerjasama_pihak_ketiga,
        beban_lain_lain,
        beban_mandatory_gedung,
        depresiasi,
        total
      FROM detail_cost
      ORDER BY periode_bulan ASC
    `);

    res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error("Detail Cost API error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch detail cost data",
      error: error.message,
      code: error.code,
    });
  }
});

// =========================================================
// PERFORMANCE ASSESSMENT
// =========================================================

app.get("/api/performance/assessment", async (req, res) => {
  try {
    const { period } = req.query;

    if (period && !/^\d{4}-\d{2}$/.test(period)) {
      return res.status(400).json({
        success: false,
        message: "Invalid period format. Use YYYY-MM.",
      });
    }

    const selectedPeriod = period ? `${period}-01` : null;

    const result = await pool.query(
      `
      SELECT
        v.*,
        p.employee_id,
        p.image_url
      FROM vw_performance_assessment v
      LEFT JOIN performance_employee_photos p
        ON LOWER(TRIM(v.employee_name)) =
          LOWER(TRIM(p.employee_name))
      WHERE $1::DATE IS NULL
        OR v.period_month = $1::DATE
      ORDER BY
        v.ranking ASC,
        v.employee_name ASC
      `,
      [selectedPeriod],
    );

    return res.status(200).json({
      success: true,
      total: result.rows.length,
      data: result.rows,
    });
  } catch (error) {
    console.error("Performance assessment API error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch performance assessment data",
      error: error.message,
      code: error.code,
    });
  }
});

// =========================================================
// PERFORMANCE UNIT
// =========================================================

app.get("/api/performance/unit", async (req, res) => {
  try {
    const { period } = req.query;

    if (period && !/^\d{4}-\d{2}$/.test(period)) {
      return res.status(400).json({
        success: false,
        message: "Invalid period format. Use YYYY-MM.",
      });
    }

    const selectedPeriod = period ? `${period}-01` : null;

    const result = await pool.query(
      `
      SELECT *
      FROM vw_performance_unit
      WHERE $1::DATE IS NULL
         OR period_month = $1::DATE
      ORDER BY is_total ASC, unit_name ASC
      `,
      [selectedPeriod],
    );

    return res.status(200).json({
      success: true,
      total: result.rows.length,
      data: result.rows,
    });
  } catch (error) {
    console.error("Performance unit API error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch performance unit data",
      error: error.message,
      code: error.code,
    });
  }
});

// =========================================================
// PERFORMANCE PERIOD
// =========================================================

// GET PERFORMANCE PERIODS
app.get("/api/performance/periode", async (req, res) => {
  try {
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

  } catch (error) {
    console.error("Performance period API error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch performance period data",
      error: error.message,
      code: error.code,
    });
  }
});


// CREATE PERFORMANCE PERIOD
app.post("/api/performance/periode", async (req, res) => {
  try {
    const { period } = req.body ?? {};

    // Validasi format YYYY-MM
    if (
      typeof period !== "string" ||
      !/^\d{4}-(0[1-9]|1[0-2])$/.test(period)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid period. Use YYYY-MM format.",
      });
    }

    const periodDate = `${period}-01`;

    const result = await pool.query(
      `
        INSERT INTO performance_periods (
          period_month,
          status
        )
        VALUES ($1::DATE, 'active')

        ON CONFLICT (period_month) DO NOTHING

        RETURNING
          period_id,
          month_number,
          period_month,
          status,
          created_at,
          updated_at
      `,
      [periodDate]
    );

    // Periode sudah pernah dibuat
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

  } catch (error) {
    console.error("Create performance period API error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to create performance period.",
      error: error.message,
      code: error.code,
    });
  }
});



// =========================================================
// PERFORMANCE EMPLOYEES
// =========================================================

app.get("/api/performance/employees", async (req, res) => {
  try {
    const { unit_id } = req.query;

    // Validasi unit_id jika dikirim
    if (unit_id && (!/^\d+$/.test(unit_id) || Number(unit_id) <= 0)) {
      return res.status(400).json({
        success: false,
        message: "Invalid unit_id",
      });
    }

    const selectedUnit = unit_id ? Number(unit_id) : null;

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
      JOIN performance_units u
        ON e.unit_id = u.id
      WHERE
        ($1::INTEGER IS NULL OR e.unit_id = $1::INTEGER)
        AND u.is_active = TRUE
      ORDER BY e.employee_name ASC
      `,
      [selectedUnit],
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
});

// =========================================================
// PERFORMANCE INPUTS
// GET  : Mengambil input berdasarkan periode dan unit
// POST : Menyimpan / memperbarui input kinerja
// =========================================================

// =========================================================
// GET PERFORMANCE INPUTS
// =========================================================

app.get("/api/performance/inputs", async (req, res) => {
  try {
    const { period, unit_id } = req.query;

    // Validasi periode
    if (!period || !/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) {
      return res.status(400).json({
        success: false,
        message: "Period is required. Use YYYY-MM format.",
      });
    }

    // Validasi unit
    if (
      unit_id &&
      (!/^\d+$/.test(unit_id) || Number(unit_id) <= 0)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid unit_id",
      });
    }

    const selectedPeriod = `${period}-01`;
    const selectedUnit = unit_id ? Number(unit_id) : null;

    const result = await pool.query(
      `
      SELECT
        e.employee_id,
        e.employee_name,
        e.position,
        e.unit_id,
        u.unit_name,

        pi.id AS input_id,
        pi.period_month,
        pi.late_frequency,
        pi.attendance_days,

        CASE
          WHEN pi.attitude_score IS NULL THEN NULL
          ELSE pi.attitude_score * 100
        END AS attitude_score,

        pi.total_sla_jobs,
        pi.completed_on_time,
        pi.total_payroll_processed,
        pi.incorrect_payroll,
        pi.additional_jobs,

        pi.created_at,
        pi.updated_at

      FROM performance_employee_photos e

      JOIN performance_units u
        ON e.unit_id = u.id

      LEFT JOIN performance_inputs pi
        ON pi.employee_id = e.employee_id
        AND pi.period_month = $1::DATE

      WHERE
        ($2::INTEGER IS NULL OR e.unit_id = $2::INTEGER)
        AND u.is_active = TRUE

      ORDER BY
        u.unit_name ASC,
        e.employee_name ASC
      `,
      [selectedPeriod, selectedUnit]
    );

    return res.status(200).json({
      success: true,
      period,
      total: result.rows.length,
      data: result.rows,
    });

  } catch (error) {
    console.error("Performance inputs GET error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch performance inputs",
      error: error.message,
      code: error.code,
    });
  }
});

// POST PERFORMANCE INPUTS
// unit_id pada level request boleh NULL untuk Semua Karyawan.
// unit_id setiap karyawan tetap diambil dari master database dan wajib valid.
app.post("/api/performance/inputs", async (req, res) => {
  const client = await pool.connect();
  let transactionStarted = false;

  try {
    const { period, unit_id, employees } = req.body ?? {};

    // Validasi periode
    if (typeof period !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) {
      return res.status(400).json({
        success: false,
        message: "Invalid period. Use YYYY-MM format.",
      });
    }

    // NULL / undefined / string kosong berarti Admin memilih Semua Karyawan.
    // Nilai unit_id yang terisi harus berupa angka positif.
    let selectedUnit = null;

    if (unit_id !== null && unit_id !== undefined && unit_id !== "") {
      const parsedUnit = Number(unit_id);

      if (!Number.isInteger(parsedUnit) || parsedUnit <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid unit_id. Use a positive unit ID or null for all units.",
        });
      }

      selectedUnit = parsedUnit;
    }

    // Validasi daftar karyawan
    if (!Array.isArray(employees) || employees.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Employees must be a non-empty array.",
      });
    }

    // Validasi employee_id dan duplikasi
    const employeeIds = employees.map((item) => Number(item?.employee_id));

    if (employeeIds.some((id) => !Number.isInteger(id) || id <= 0) || new Set(employeeIds).size !== employeeIds.length) {
      return res.status(400).json({
        success: false,
        message: "Invalid or duplicate employee_id.",
      });
    }

    // Validasi nilai angka non-negatif. Nilai kosong disimpan sebagai NULL.
    const parseInteger = (value, field) => {
      if (value === null || value === undefined || value === "") {
        return null;
      }

      const number = Number(value);

      if (!Number.isInteger(number) || number < 0) {
        throw new Error(`${field} must be a non-negative integer.`);
      }

      return number;
    };

    // Frontend mengirim skor sikap 0-100, database menyimpan 0-1.
    const parseAttitude = (value) => {
      if (value === null || value === undefined || value === "") {
        return null;
      }

      const number = Number(value);

      if (!Number.isFinite(number) || number < 0 || number > 100) {
        throw new Error("attitude_score must be between 0 and 100.");
      }

      return number / 100;
    };

    // Ambil unit dan identitas karyawan dari master database.
    const employeeCheck = await client.query(
      `
        SELECT employee_id, employee_name, position, unit_id
        FROM performance_employee_photos
        WHERE employee_id = ANY($1::INTEGER[])
      `,
      [employeeIds],
    );

    const employeeMasterMap = new Map(employeeCheck.rows.map((row) => [Number(row.employee_id), row]));

    if (employeeMasterMap.size !== employeeIds.length) {
      return res.status(400).json({
        success: false,
        message: "Some employees were not found in employee master.",
      });
    }

    // Siapkan data final. Unit selalu mengikuti master database,
    // bukan nilai unit_id dari request frontend.
    const normalizedEmployees = employees.map((employee) => {
      const employeeId = Number(employee.employee_id);
      const master = employeeMasterMap.get(employeeId);

      return {
        employee_id: employeeId,
        unit_id: Number(master.unit_id),
        late_frequency: employee.late_frequency,
        attendance_days: employee.attendance_days,
        attitude_score: employee.attitude_score,
        total_sla_jobs: employee.total_sla_jobs,
        completed_on_time: employee.completed_on_time,
        total_payroll_processed: employee.total_payroll_processed,
        incorrect_payroll: employee.incorrect_payroll,
        additional_jobs: employee.additional_jobs,
      };
    });

    // Pastikan setiap karyawan memiliki unit valid di master.
    if (normalizedEmployees.some((employee) => !Number.isInteger(employee.unit_id) || employee.unit_id <= 0)) {
      return res.status(400).json({
        success: false,
        message: "Each employee must have a valid unit_id in employee master.",
      });
    }

    // Jika Admin memilih satu unit, semua karyawan harus berasal dari unit itu.
    // Jika selectedUnit NULL, data lintas unit diperbolehkan.
    if (selectedUnit !== null && normalizedEmployees.some((employee) => employee.unit_id !== selectedUnit)) {
      return res.status(400).json({
        success: false,
        message: "Some employees do not belong to the selected unit.",
      });
    }

    const selectedPeriod = `${period}-01`;
    const periodCheck = await client.query(
      `
    SELECT period_id
    FROM performance_periods
    WHERE period_month = $1::DATE
      AND status = 'active'
    LIMIT 1
  `,
      [selectedPeriod],
    );

    if (periodCheck.rowCount === 0) {
      return res.status(400).json({
        success: false,
        message: "The selected performance period is not registered or is inactive.",
      });
    }

    await client.query("BEGIN");
    transactionStarted = true;

    let savedCount = 0;

    for (const employee of normalizedEmployees) {
      const master = employeeMasterMap.get(employee.employee_id);

      const lateFrequency = parseInteger(employee.late_frequency, "late_frequency");
      const attendanceDays = parseInteger(employee.attendance_days, "attendance_days");
      const attitudeScore = parseAttitude(employee.attitude_score);
      const totalSlaJobs = parseInteger(employee.total_sla_jobs, "total_sla_jobs");
      const completedOnTime = parseInteger(employee.completed_on_time, "completed_on_time");
      const totalPayrollProcessed = parseInteger(employee.total_payroll_processed, "total_payroll_processed");
      const incorrectPayroll = parseInteger(employee.incorrect_payroll, "incorrect_payroll");
      const additionalJobs = parseInteger(employee.additional_jobs, "additional_jobs");

      await client.query(
        `
          INSERT INTO performance_inputs (
            employee_id,
            employee_name,
            position,
            unit_id,
            period_month,
            late_frequency,
            attendance_days,
            attitude_score,
            total_sla_jobs,
            completed_on_time,
            total_payroll_processed,
            incorrect_payroll,
            additional_jobs
          )
          VALUES (
            $1, $2, $3, $4, $5::DATE,
            $6, $7, $8, $9, $10, $11, $12, $13
          )
          ON CONFLICT (employee_id, period_month)
          DO UPDATE SET
            employee_name = EXCLUDED.employee_name,
            position = EXCLUDED.position,
            unit_id = EXCLUDED.unit_id,
            late_frequency = EXCLUDED.late_frequency,
            attendance_days = EXCLUDED.attendance_days,
            attitude_score = EXCLUDED.attitude_score,
            total_sla_jobs = EXCLUDED.total_sla_jobs,
            completed_on_time = EXCLUDED.completed_on_time,
            total_payroll_processed = EXCLUDED.total_payroll_processed,
            incorrect_payroll = EXCLUDED.incorrect_payroll,
            additional_jobs = EXCLUDED.additional_jobs,
            updated_at = NOW()
        `,
        [employee.employee_id, master.employee_name, master.position, employee.unit_id, selectedPeriod, lateFrequency, attendanceDays, attitudeScore, totalSlaJobs, completedOnTime, totalPayrollProcessed, incorrectPayroll, additionalJobs],
      );

      savedCount += 1;
    }

    await client.query("COMMIT");
    transactionStarted = false;

    return res.status(200).json({
      success: true,
      message: "Performance inputs saved successfully.",
      period,
      unit_id: selectedUnit,
      total_saved: savedCount,
    });
  } catch (error) {
    if (transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error("Performance inputs rollback error:", rollbackError);
      }
    }

    console.error("Performance inputs POST error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to save performance inputs.",
      error: error.message,
      code: error.code,
    });
  } finally {
    client.release();
  }
});

// DELETE PERFORMANCE INPUT PER EMPLOYEE
// =========================================================

app.delete("/api/performance/inputs/:employee_id", async (req, res) => {
  try {
    const { employee_id } = req.params;
    const { period } = req.query;

    // Validasi employee_id
    if (!/^\d+$/.test(employee_id) || Number(employee_id) <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee_id.",
      });
    }

    // Validasi periode
    if (!period || !/^\d{4}-\d{2}$/.test(period)) {
      return res.status(400).json({
        success: false,
        message: "Invalid period. Use YYYY-MM format.",
      });
    }

    // Hapus hanya data karyawan pada periode terpilih
    const result = await pool.query(
      `
      DELETE FROM performance_inputs
      WHERE employee_id = $1
        AND period_month = $2::DATE
      RETURNING id, employee_name
      `,
      [Number(employee_id), `${period}-01`],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Performance input data not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Performance input deleted successfully.",
      deleted: result.rows[0],
    });
  } catch (error) {
    console.error("Performance inputs DELETE error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete performance input.",
      error: error.message,
      code: error.code,
    });
  }
});

// =========================================================
// START SERVER
// =========================================================

const PORT = process.env.PORT || 3000;

const server = app.listen(PORT, () => {
  console.log(`Backend running on http://localhost:${PORT}`);
});

// =========================================================
// GRACEFUL SHUTDOWN
// =========================================================

let isShuttingDown = false;

const shutdown = async (signal) => {
  if (isShuttingDown) return;

  isShuttingDown = true;

  console.log(`${signal} received. Starting graceful shutdown...`);

  // 1. Stop menerima request HTTP baru.
  server.close(async (serverError) => {
    if (serverError) {
      console.error("Error closing HTTP server:", serverError);
      process.exit(1);
      return;
    }

    console.log("HTTP server closed.");

    try {
      // 2. Tunggu seluruh koneksi database selesai.
      await pool.end();

      console.log("PostgreSQL pool closed.");

      // 3. Keluar setelah semua proses selesai.
      process.exit(0);
    } catch (error) {
      console.error("Error while closing PostgreSQL pool:", error);
      process.exit(1);
    }
  });
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
