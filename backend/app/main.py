from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .config import settings
from .database import Base, engine
from .routes import analysis, auth, contact, dashboard, reports, specialties


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    settings.upload_path  # ensure dirs exist
    settings.model_path
    yield


app = FastAPI(
    title="MedVision AI API",
    version="1.0.0",
    description="Medical imaging decision-support API. For research use only; not a medical device.",
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware, allow_origins=settings.cors_list, allow_credentials=True, allow_methods=["*"], allow_headers=["*"]
)

for r in (auth.router, specialties.router, analysis.router, dashboard.router, reports.router, contact.router):
    app.include_router(r)


@app.exception_handler(Exception)
async def unhandled(_: Request, exc: Exception):
    return JSONResponse(status_code=500, content={"detail": f"Internal error: {type(exc).__name__}"})


@app.get("/api/health", tags=["system"])
def health():
    return {"status": "ok"}
