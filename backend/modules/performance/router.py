
from fastapi import APIRouter
from . import assessment, employees, inputs, periode, unit, my_performance

router = APIRouter(
    prefix="/api/performance",
    tags=["Performance"]
)

router.include_router(assessment.router)
router.include_router(employees.router)
router.include_router(inputs.router)
router.include_router(periode.router)
router.include_router(unit.router)
router.include_router(my_performance.router)
