import re

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import text

from database import engine
router = APIRouter()


@router.get("/assessment")
def get_performance_assessment(
    period: str | None = Query(default=None)
):
    if period and not re.fullmatch(r"\d{4}-\d{2}", period):
        raise HTTPException(
            status_code=400,
            detail="Invalid period. Use YYYY-MM format."
        )

    try:
        query = text("""
            SELECT
                v.*,
                p.employee_id,
                p.image_url
            FROM vw_performance_assessment v
            LEFT JOIN performance_employee_photos p
                ON LOWER(TRIM(v.employee_name))
                = LOWER(TRIM(p.employee_name))
            WHERE
                (CAST(:selected_period AS DATE) IS NULL
                OR v.period_month = CAST(:selected_period AS DATE))
            ORDER BY
                v.ranking ASC,
                v.employee_name ASC
        """)

        with engine.connect() as connection:
            rows = connection.execute(
                query,
                {
                    "selected_period": (
                        f"{period}-01" if period else None
                    )
                }
            ).mappings().all()

        data = [dict(row) for row in rows]

        return {
            "success": True,
            "total": len(data),
            "data": data
        }

    except Exception as error:
        import traceback

        print("Performance assessment GET error:")
        traceback.print_exc()

        raise HTTPException(
            status_code=500,
            detail=str(error)
        )