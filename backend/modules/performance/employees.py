
from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import text

from database import engine

router = APIRouter()


@router.get("/employees")
def get_performance_employees(
    unit_id: int | None = Query(default=None, gt=0)
):
    try:
        query = text("""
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
                (
                    CAST(:unit_id AS INTEGER) IS NULL
                    OR e.unit_id = CAST(:unit_id AS INTEGER)
                )
                AND u.is_active = TRUE
            ORDER BY e.employee_name ASC
        """)

        with engine.connect() as connection:
            rows = connection.execute(
                query,
                {"unit_id": unit_id}
            ).mappings().all()

        data = [dict(row) for row in rows]

        return {
            "success": True,
            "total": len(data),
            "data": data
        }

    except Exception as error:
        import traceback

        print("Performance employees GET error:")
        traceback.print_exc()

        raise HTTPException(
            status_code=500,
            detail="Failed to fetch performance employees"
        )
