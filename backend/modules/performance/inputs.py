
import re
from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from sqlalchemy import text, bindparam

from database import engine

router = APIRouter()


class EmployeeInput(BaseModel):
    employee_id: int
    late_frequency: Any = None
    attendance_days: Any = None
    attitude_score: Any = None
    total_sla_jobs: Any = None
    completed_on_time: Any = None
    total_payroll_processed: Any = None
    incorrect_payroll: Any = None
    additional_jobs: Any = None


class InputsRequest(BaseModel):
    period: str
    unit_id: int | None = None
    employees: list[EmployeeInput]


def parse_integer(value, field):
    if value is None or value == "":
        return None

    try:
        number = float(value)
    except (ValueError, TypeError):
        raise ValueError(
            f"{field} must be a non-negative integer."
        )

    if not number.is_integer() or number < 0:
        raise ValueError(
            f"{field} must be a non-negative integer."
        )

    return int(number)


def parse_attitude(value):
    if value is None or value == "":
        return None

    try:
        number = float(value)
    except (ValueError, TypeError):
        raise ValueError(
            "attitude_score must be between 0 and 100."
        )

    if not 0 <= number <= 100:
        raise ValueError(
            "attitude_score must be between 0 and 100."
        )

    return number / 100


# ============================================================
# GET PERFORMANCE INPUTS
# ============================================================

@router.get("/inputs")
def get_performance_inputs(
    period: str,
    unit_id: int | None = None
):
    if not re.fullmatch(r"\d{4}-\d{2}", period):
        raise HTTPException(
            status_code=400,
            detail="Period is required. Use YYYY-MM format."
        )

    if unit_id is not None and unit_id <= 0:
        raise HTTPException(
            status_code=400,
            detail="Invalid unit_id."
        )

    try:
        query = text("""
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
                AND pi.period_month = CAST(:period AS DATE)

            WHERE
                (
                    CAST(:unit_id AS INTEGER) IS NULL
                    OR e.unit_id = CAST(:unit_id AS INTEGER)
                )
                AND u.is_active = TRUE

            ORDER BY
                u.unit_name,
                e.employee_name
        """)

        with engine.connect() as connection:
            rows = connection.execute(
                query,
                {
                    "period": f"{period}-01",
                    "unit_id": unit_id
                }
            ).mappings().all()

        data = [dict(row) for row in rows]

        return {
            "success": True,
            "period": period,
            "total": len(data),
            "data": data
        }

    except Exception as error:
        import traceback

        print("Performance inputs GET error:")
        traceback.print_exc()

        raise HTTPException(
            status_code=500,
            detail="Failed to fetch performance inputs"
        )


# ============================================================
# POST SAVE PERFORMANCE INPUTS
# ============================================================

@router.post("/inputs")
def save_performance_inputs(payload: InputsRequest):

    period = payload.period
    selected_unit = payload.unit_id
    employees = payload.employees

    # VALIDATE PERIOD
    if not re.fullmatch(r"\d{4}-\d{2}", period):
        raise HTTPException(
            status_code=400,
            detail="Invalid period. Use YYYY-MM format."
        )

    try:
        from datetime import datetime
        datetime.strptime(period, "%Y-%m")
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Invalid month."
        )

    # VALIDATE UNIT
    if selected_unit is not None and selected_unit <= 0:
        raise HTTPException(
            status_code=400,
            detail="Invalid unit_id."
        )

    # VALIDATE EMPLOYEES
    if not employees:
        raise HTTPException(
            status_code=400,
            detail="Employees must be a non-empty array."
        )

    employee_ids = [item.employee_id for item in employees]

    if any(employee_id <= 0 for employee_id in employee_ids):
        raise HTTPException(
            status_code=400,
            detail="Invalid employee_id."
        )

    if len(set(employee_ids)) != len(employee_ids):
        raise HTTPException(
            status_code=400,
            detail="Invalid or duplicate employee_id."
        )

    selected_period = f"{period}-01"

    employee_query = text("""
        SELECT
            employee_id,
            employee_name,
            position,
            unit_id
        FROM performance_employee_photos
        WHERE employee_id IN :employee_ids
    """).bindparams(
        bindparam("employee_ids", expanding=True)
    )

    save_query = text("""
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
            :employee_id,
            :employee_name,
            :position,
            :unit_id,
            CAST(:period_month AS DATE),
            :late_frequency,
            :attendance_days,
            :attitude_score,
            :total_sla_jobs,
            :completed_on_time,
            :total_payroll_processed,
            :incorrect_payroll,
            :additional_jobs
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
    """)

    try:
        with engine.begin() as connection:

            # Ambil master data karyawan
            employee_rows = connection.execute(
                employee_query,
                {"employee_ids": employee_ids}
            ).mappings().all()

            if len(employee_rows) != len(employee_ids):
                raise HTTPException(
                    status_code=400,
                    detail="Some employees were not found in employee master data."
                )

            employee_master = {
                int(row["employee_id"]): dict(row)
                for row in employee_rows
            }

            # Validasi unit karyawan
            for employee in employee_rows:

                master_unit_id = employee["unit_id"]

                if master_unit_id is None or int(master_unit_id) <= 0:
                    raise HTTPException(
                        status_code=400,
                        detail=(
                            f"Employee {employee['employee_id']} "
                            "does not have a valid unit_id in master data."
                        )
                    )

                if (
                    selected_unit is not None
                    and int(master_unit_id) != selected_unit
                ):
                    raise HTTPException(
                        status_code=400,
                        detail="Some employees do not belong to the selected unit."
                    )

            # Simpan seluruh input karyawan
            for employee in employees:

                master = employee_master[employee.employee_id]

                connection.execute(
                    save_query,
                    {
                        "employee_id": employee.employee_id,
                        "employee_name": master["employee_name"],
                        "position": master["position"],
                        "unit_id": int(master["unit_id"]),
                        "period_month": selected_period,
                        "late_frequency": parse_integer(
                            employee.late_frequency,
                            "late_frequency"
                        ),
                        "attendance_days": parse_integer(
                            employee.attendance_days,
                            "attendance_days"
                        ),
                        "attitude_score": parse_attitude(
                            employee.attitude_score
                        ),
                        "total_sla_jobs": parse_integer(
                            employee.total_sla_jobs,
                            "total_sla_jobs"
                        ),
                        "completed_on_time": parse_integer(
                            employee.completed_on_time,
                            "completed_on_time"
                        ),
                        "total_payroll_processed": parse_integer(
                            employee.total_payroll_processed,
                            "total_payroll_processed"
                        ),
                        "incorrect_payroll": parse_integer(
                            employee.incorrect_payroll,
                            "incorrect_payroll"
                        ),
                        "additional_jobs": parse_integer(
                            employee.additional_jobs,
                            "additional_jobs"
                        )
                    }
                )

        return {
            "success": True,
            "message": "Performance inputs saved successfully.",
            "period": period,
            "unit_id": selected_unit,
            "total_saved": len(employees)
        }

    except HTTPException:
        raise

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error)
        )

    except Exception as error:
        import traceback

        print("Performance inputs POST error:")
        traceback.print_exc()

        raise HTTPException(
            status_code=500,
            detail="Failed to save performance inputs"
        )


# ============================================================
# DELETE PERFORMANCE INPUT
# ============================================================

@router.delete("/inputs/{employee_id}")
def delete_performance_input(employee_id: int, period: str):

    # VALIDATE EMPLOYEE ID
    if employee_id <= 0:
        raise HTTPException(
            status_code=400,
            detail="Invalid employee_id."
        )

    # VALIDATE PERIOD
    if not re.fullmatch(r"\d{4}-\d{2}", period):
        raise HTTPException(
            status_code=400,
            detail="Invalid period. Use YYYY-MM format."
        )

    try:
        from datetime import datetime

        datetime.strptime(period, "%Y-%m")

    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Invalid month."
        )

    try:
        delete_query = text("""
            DELETE FROM performance_inputs
            WHERE employee_id = :employee_id
            AND period_month = CAST(:period AS DATE)
        """)

        with engine.begin() as connection:
            result = connection.execute(
                delete_query,
                {
                    "employee_id": employee_id,
                    "period": f"{period}-01"
                }
            )

        if result.rowcount == 0:
            raise HTTPException(
                status_code=404,
                detail="Performance input not found."
            )

        return {
            "success": True,
            "message": "Performance input deleted successfully.",
            "employee_id": employee_id,
            "period": period
        }

    except HTTPException:
        raise

    except Exception as error:
        import traceback

        print("Performance inputs DELETE error:")
        traceback.print_exc()

        raise HTTPException(
            status_code=500,
            detail="Failed to delete performance input."
        )
