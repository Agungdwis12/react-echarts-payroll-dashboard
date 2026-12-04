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
  max: 3,
});

export default async function handler(req, res) {
  if (!["GET", "POST"].includes(req.method)) {
    res.setHeader("Allow", ["GET", "POST"]);

    return res.status(405).json({
      success: false,
      message: "Method not allowed",
    });
  }

  // =====================================================
  // GET PERFORMANCE INPUTS
  // =====================================================
  if (req.method === "GET") {
    try {
      const { period, unit_id } = req.query;

      if (!period || !/^\d{4}-\d{2}$/.test(period)) {
        return res.status(400).json({
          success: false,
          message: "Period is required. Use YYYY-MM format.",
        });
      }

      if (unit_id && (!/^\d+$/.test(String(unit_id)) || Number(unit_id) <= 0)) {
        return res.status(400).json({
          success: false,
          message: "Invalid unit_id.",
        });
      }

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
          u.unit_name,
          e.employee_name
        `,
        [`${period}-01`, selectedUnit],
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
      });
    }
  }

  // =====================================================
  // POST PERFORMANCE INPUTS
  // =====================================================

  let client;

  try {
    const { period, unit_id, employees } = req.body || {};

    // -----------------------------------------------------
    // VALIDATE PERIOD
    // -----------------------------------------------------
    if (!period || !/^\d{4}-\d{2}$/.test(period)) {
      return res.status(400).json({
        success: false,
        message: "Invalid period. Use YYYY-MM format.",
      });
    }

    // -----------------------------------------------------
    // VALIDATE UNIT
    // unit_id boleh NULL jika memilih Semua Karyawan
    // -----------------------------------------------------
    const selectedUnit = unit_id === null || unit_id === undefined || unit_id === "" ? null : Number(unit_id);

    if (selectedUnit !== null && (!Number.isInteger(selectedUnit) || selectedUnit <= 0)) {
      return res.status(400).json({
        success: false,
        message: "Invalid unit_id.",
      });
    }

    // -----------------------------------------------------
    // VALIDATE EMPLOYEES
    // -----------------------------------------------------
    if (!Array.isArray(employees) || employees.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Employees must be a non-empty array.",
      });
    }

    const employeeIds = employees.map((item) => Number(item.employee_id));

    if (employeeIds.some((id) => !Number.isInteger(id) || id <= 0) || new Set(employeeIds).size !== employeeIds.length) {
      return res.status(400).json({
        success: false,
        message: "Invalid or duplicate employee_id.",
      });
    }

    const selectedPeriod = `${period}-01`;

    // -----------------------------------------------------
    // CONNECT DATABASE
    // -----------------------------------------------------
    client = await pool.connect();

    // -----------------------------------------------------
    // GET EMPLOYEE MASTER DATA
    // Ambil unit_id asli setiap karyawan dari master
    // -----------------------------------------------------
    const employeeCheck = await client.query(
      `
      SELECT
        employee_id,
        employee_name,
        position,
        unit_id

      FROM performance_employee_photos

      WHERE employee_id = ANY($1::INTEGER[])
      `,
      [employeeIds],
    );

    if (employeeCheck.rows.length !== employeeIds.length) {
      return res.status(400).json({
        success: false,
        message: "Some employees were not found in employee master data.",
      });
    }

    // -----------------------------------------------------
    // VALIDATE EMPLOYEE UNIT
    // Jika memilih unit tertentu, pastikan semua karyawan
    // memang berasal dari unit tersebut.
    //
    // Jika Semua Karyawan (selectedUnit = null),
    // setiap karyawan tetap menggunakan unit master masing-masing.
    // -----------------------------------------------------
    if (selectedUnit !== null && employeeCheck.rows.some((employee) => Number(employee.unit_id) !== selectedUnit)) {
      return res.status(400).json({
        success: false,
        message: "Some employees do not belong to the selected unit.",
      });
    }

    // Pastikan setiap karyawan memiliki unit_id valid
    const invalidEmployee = employeeCheck.rows.find((employee) => employee.unit_id === null || employee.unit_id === undefined || !Number.isInteger(Number(employee.unit_id)) || Number(employee.unit_id) <= 0);

    if (invalidEmployee) {
      return res.status(400).json({
        success: false,
        message: `Employee ${invalidEmployee.employee_id} does not have a valid unit_id in master data.`,
      });
    }

    // Buat mapping employee_id ke data master
    const employeeMasterMap = new Map(employeeCheck.rows.map((employee) => [Number(employee.employee_id), employee]));

    // -----------------------------------------------------
    // PARSE INTEGER
    // -----------------------------------------------------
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

    // -----------------------------------------------------
    // PARSE ATTITUDE SCORE
    // Frontend: 0 - 100
    // Database: 0 - 1
    // -----------------------------------------------------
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

    // -----------------------------------------------------
    // START TRANSACTION
    // -----------------------------------------------------
    await client.query("BEGIN");

    // -----------------------------------------------------
    // SAVE PERFORMANCE INPUTS
    // -----------------------------------------------------
    for (const employee of employees) {
      const employeeId = Number(employee.employee_id);

      // Ambil identitas dan unit dari master database
      const master = employeeMasterMap.get(employeeId);

      if (!master) {
        throw new Error(`Employee ${employeeId} not found in master data.`);
      }

      const masterUnitId = Number(master.unit_id);

      if (!Number.isInteger(masterUnitId) || masterUnitId <= 0) {
        throw new Error(`Employee ${employeeId} has an invalid unit_id.`);
      }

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
          $1,
          $2,
          $3,
          $4,
          $5::DATE,
          $6,
          $7,
          $8,
          $9,
          $10,
          $11,
          $12,
          $13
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
        [
          employeeId,
          master.employee_name,
          master.position,
          masterUnitId,
          selectedPeriod,
          parseInteger(employee.late_frequency, "late_frequency"),
          parseInteger(employee.attendance_days, "attendance_days"),
          parseAttitude(employee.attitude_score),
          parseInteger(employee.total_sla_jobs, "total_sla_jobs"),
          parseInteger(employee.completed_on_time, "completed_on_time"),
          parseInteger(employee.total_payroll_processed, "total_payroll_processed"),
          parseInteger(employee.incorrect_payroll, "incorrect_payroll"),
          parseInteger(employee.additional_jobs, "additional_jobs"),
        ],
      );
    }

    // -----------------------------------------------------
    // COMMIT TRANSACTION
    // -----------------------------------------------------
    await client.query("COMMIT");

    return res.status(200).json({
      success: true,
      message: "Performance inputs saved successfully.",
      period,
      unit_id: selectedUnit,
      total_saved: employees.length,
    });
  } catch (error) {
    if (client) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error("Performance inputs rollback error:", rollbackError);
      }
    }

    console.error("Performance inputs POST error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to save performance inputs",
      error: error.message,
    });
  } finally {
    if (client) {
      client.release();
    }
  }
}
