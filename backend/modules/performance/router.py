from fastapi import APIRouter

from . import assessment
from . import employees
from . import inputs
from . import periode
from . import unit

router = APIRouter(
    prefix="/api/performance",
    tags=["Performance"]
)

router.include_router(assessment.router)
router.include_router(employees.router)
router.include_router(inputs.router)
router.include_router(periode.router)
router.include_router(unit.router)