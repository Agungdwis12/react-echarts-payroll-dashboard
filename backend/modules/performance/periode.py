import re
from datetime import datetime

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from sqlalchemy import text

from database import engine

router = APIRouter()


class PeriodRequest(BaseModel):
    period: str


@router.get("/periode")
def get_performance_periods():
    try:
        query = text("""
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
        """)

        with engine.connect() as connection:
            rows = connection.execute(query).mappings().all()

        data = [dict(row) for row in rows]

        return {
            "success": True,
            "total": len(data),
            "data": data
        }

    except Exception as error:
        print("Performance periods GET error:", str(error))
        raise HTTPException(
            status_code=500,
            detail="Failed to fetch performance periods"
        )


@router.post("/periode", status_code=201)
def create_performance_period(payload: PeriodRequest):
    period = payload.period

    if not re.fullmatch(r"\d{4}-\d{2}", period):
        raise HTTPException(
            status_code=400,
            detail="Invalid period. Use YYYY-MM format."
        )

    try:
        parsed_period = datetime.strptime(period, "%Y-%m")
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Invalid month. Use a valid YYYY-MM period."
        )

    selected_period = parsed_period.strftime("%Y-%m-01")

    query = text("""
        INSERT INTO performance_periods (
            period_month,
            status
        )
        VALUES (
            CAST(:period_month AS DATE),
            'active'
        )
        ON CONFLICT (period_month)
        DO NOTHING
        RETURNING
            period_id,
            month_number,
            period_month,
            status,
            created_at,
            updated_at
    """)

    try:
        with engine.begin() as connection:
            result = connection.execute(
                query,
                {"period_month": selected_period}
            ).mappings().first()

        if result is None:
            raise HTTPException(
                status_code=409,
                detail="Period already exists."
            )

        return {
            "success": True,
            "message": "Performance period created successfully.",
            "data": dict(result)
        }

    except HTTPException:
        raise
    except Exception as error:
        print("Performance periods POST error:", str(error))
        raise HTTPException(
            status_code=500,
            detail="Failed to create performance period"
        )
        

# ============================================================
# DELETE PERFORMANCE PERIOD
# ============================================================

@router.delete("/periode")
def delete_performance_period(period: str):

    # VALIDATE PERIOD FORMAT
    if not re.fullmatch(r"\d{4}-(0[1-9]|1[0-2])", period):
        raise HTTPException(
            status_code=400,
            detail="Invalid period. Use YYYY-MM format."
        )

    try:
        datetime.strptime(period, "%Y-%m")
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Invalid month."
        )

    selected_period = f"{period}-01"

    try:
        with engine.begin() as connection:

            # 1. Check whether period exists and lock it
            period_query = text("""
                SELECT period_id
                FROM performance_periods
                WHERE period_month = CAST(:period AS DATE)
                FOR UPDATE
            """)

            period_result = connection.execute(
                period_query,
                {"period": selected_period}
            ).mappings().first()

            if period_result is None:
                raise HTTPException(
                    status_code=404,
                    detail="Performance period not found."
                )

            # 2. Check existing performance input
            check_query = text("""
                SELECT COUNT(*) AS total
                FROM performance_inputs
                WHERE period_month = CAST(:period AS DATE)
            """)

            check_result = connection.execute(
                check_query,
                {"period": selected_period}
            ).mappings().first()

            if check_result["total"] > 0:
                raise HTTPException(
                    status_code=409,
                    detail=(
                        f"Period {period} cannot be deleted "
                        "because it still has performance input data."
                    )
                )

            # 3. Delete empty period
            delete_query = text("""
                DELETE FROM performance_periods
                WHERE period_month = CAST(:period AS DATE)
            """)

            connection.execute(
                delete_query,
                {"period": selected_period}
            )

        return {
            "success": True,
            "message": "Performance period deleted successfully.",
            "period": period
        }

    except HTTPException:
        raise

    except Exception as error:
        import traceback
        traceback.print_exc()

        raise HTTPException(
            status_code=500,
            detail="Failed to delete performance period."
        )
