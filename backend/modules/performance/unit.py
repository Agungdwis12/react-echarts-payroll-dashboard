import re

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import text

from database import engine

router = APIRouter()


@router.get("/unit")
def get_performance_units(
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
                period_month,
                unit_name,
                jumlah_karyawan,
                score_lateness,
                score_attendance,
                score_attitude,
                score_sla,
                score_payroll_accuracy,
                score_additional_work,
                discipline_subtotal,
                productivity_subtotal,
                final_score,
                predicate,
                jumlah_sangat_baik,
                jumlah_baik,
                jumlah_cukup,
                jumlah_kurang,
                is_total
            FROM vw_performance_unit
            WHERE
                (CAST(:selected_period AS DATE) IS NULL
                OR period_month = CAST(:selected_period AS DATE))
            ORDER BY
                is_total ASC,
                unit_name ASC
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

        print("Performance unit GET error:")
        traceback.print_exc()

        raise HTTPException(
            status_code=500,
            detail=str(error)
        )