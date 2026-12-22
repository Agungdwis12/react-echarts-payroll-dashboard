
import hashlib

from fastapi import APIRouter, HTTPException, Request
from sqlalchemy import text

from database import engine

router = APIRouter()


@router.get("/my-performance")
def get_my_performance(request: Request):
    try:
        # =========================================
        # 1. VALIDASI SESSION LOGIN
        # =========================================

        token = request.cookies.get("payroll_session")

        if not token:
            raise HTTPException(
                status_code=401,
                detail="Session tidak ditemukan. Silakan login terlebih dahulu."
            )

        # Hash token dengan algoritma yang sama seperti Node.js
        token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()

        with engine.connect() as connection:

            # Ambil identitas user berdasarkan session
            user_query = text("""
                SELECT
                    u.id,
                    u.employee_id,
                    u.performance_employee_id,
                    u.name,
                    u.role,
                    u.is_active
                FROM user_sessions s
                JOIN users u ON u.id = s.user_id
                WHERE s.token_hash = :token_hash
                  AND s.expires_at > NOW()
                  AND s.revoked_at IS NULL
                  AND u.is_active = TRUE
                LIMIT 1
            """)

            user = connection.execute(
                user_query,
                {"token_hash": token_hash}
            ).mappings().first()

            if not user:
                raise HTTPException(
                    status_code=401,
                    detail="Session tidak valid atau sudah berakhir."
                )

            # =========================================
            # 2. VALIDASI ROLE EMPLOYEE
            # =========================================

            user_role = str(user["role"] or "").strip().lower()

            if user_role != "employee":
                raise HTTPException(
                    status_code=403,
                    detail="Kamu tidak memiliki akses ke My Performance."
                )

            performance_employee_id = user["performance_employee_id"]

            if performance_employee_id is None or int(performance_employee_id) <= 0:
                raise HTTPException(
                    status_code=403,
                    detail="Akun belum terhubung dengan data karyawan."
                )

            # =========================================
            # 3. DATA PERFORMANCE PERSONAL
            # =========================================

            personal_query = text("""
                SELECT
                    v.*,
                    pi.employee_id,
                    p.image_url
                FROM vw_performance_assessment v
                JOIN performance_inputs pi
                    ON pi.id = v.input_id
                JOIN performance_employee_photos p
                    ON p.employee_id = pi.employee_id
                WHERE pi.employee_id = :employee_id
                ORDER BY v.period_month ASC
            """)

            personal_rows = connection.execute(
                personal_query,
                {"employee_id": performance_employee_id}
            ).mappings().all()

            personal = [dict(row) for row in personal_rows]

            # =========================================
            # 4. TOP 3 KARYAWAN SETIAP PERIODE
            # =========================================

            top_three_query = text("""
                WITH ranked_employees AS (
                    SELECT
                        v.*,
                        pi.employee_id,
                        p.image_url,
                        ROW_NUMBER() OVER (
                            PARTITION BY v.period_month
                            ORDER BY v.final_score DESC, v.employee_name ASC
                        ) AS top_position
                    FROM vw_performance_assessment v
                    JOIN performance_inputs pi
                        ON pi.id = v.input_id
                    LEFT JOIN performance_employee_photos p
                        ON p.employee_id = pi.employee_id
                )
                SELECT *
                FROM ranked_employees
                WHERE top_position <= 3
                ORDER BY period_month ASC, top_position ASC
            """)

            top_three_rows = connection.execute(
                top_three_query
            ).mappings().all()
            # Kelompokkan Top 3 berdasarkan periode
            top_three_by_period = {}

            for row in top_three_rows:
                row_data = dict(row)
                period = str(row_data["period_month"])[:7]

                if period not in top_three_by_period:
                    top_three_by_period[period] = []

                top_three_by_period[period].append(row_data)

            # =========================================
            # 5. TOTAL KARYAWAN SETIAP PERIODE
            # =========================================

            total_query = text("""
                SELECT
                    period_month,
                    COUNT(*)::INTEGER AS total_employees
                FROM vw_performance_assessment
                GROUP BY period_month
                ORDER BY period_month ASC
            """)

            total_rows = connection.execute(
                total_query
            ).mappings().all()

            total_by_period = {}

            for row in total_rows:
                period = str(row["period_month"])[:7]
                total_by_period[period] = int(row["total_employees"])

            # =========================================
            # 6. DAFTAR PERIODE PERSONAL
            # =========================================

            periods = sorted({
                str(row["period_month"])[:7]
                for row in personal_rows
            })

        # =========================================
        # 7. RESPONSE
        # =========================================

        return {
            "success": True,
            "data": {
                "personal": personal,
                "periods": periods,
                "topThreeByPeriod": top_three_by_period,
                "totalByPeriod": total_by_period
            }
        }

    except HTTPException:
        raise

    except Exception as error:
        print("FastAPI My Performance error:", str(error))

        raise HTTPException(
            status_code=500,
            detail="Gagal mengambil data My Performance."
        )
