from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.core.config import settings
from app.routers import activity, auth, health, meals, profile

app = FastAPI(title=settings.app_name)


@app.exception_handler(RequestValidationError)
async def validation_error(_request: Request, error: RequestValidationError) -> JSONResponse:
    """FastAPI's 422 without the submitted values.

    Echoing them would send passwords back, and NaN cannot be written as JSON.
    """
    detail = [{key: item[key] for key in ("type", "loc", "msg")} for item in error.errors()]
    return JSONResponse({"detail": detail}, status.HTTP_422_UNPROCESSABLE_CONTENT)


# All endpoints live under /api; the Vite dev server proxies that prefix here.
app.include_router(health.router, prefix="/api")
app.include_router(auth.router, prefix="/api")
app.include_router(profile.router, prefix="/api")
app.include_router(meals.router, prefix="/api")
app.include_router(activity.router, prefix="/api")
