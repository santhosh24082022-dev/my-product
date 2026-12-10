from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api.v1.router import api_router
from app.core.config import settings
from app.core.openapi import export_openapi, operation_id
from app.db.session import SessionLocal
from app.services.seed import seed_roles
from app.services.uploads import UPLOAD_ROOT, URL_PREFIX


@asynccontextmanager
async def lifespan(_: FastAPI):
    if settings.export_openapi:  # dev: keep openapi.json fresh so the frontend client regenerates on every reload
        export_openapi(app)
    with SessionLocal() as db:  # needs the migrated schema; run `npm run db:migrate` first
        seed_roles(db)
    yield

app = FastAPI(
    lifespan=lifespan,
    generate_unique_id_function=operation_id,
    title="myproduct api",
    description="E-commerce backend API",
    version="0.1.0",
    docs_url="/docs",  # Swagger UI
    redoc_url="/redoc",
    openapi_url="/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix="/api/v1")
UPLOAD_ROOT.mkdir(parents=True, exist_ok=True)
app.mount(URL_PREFIX, StaticFiles(directory=UPLOAD_ROOT), name="uploads")  # product images


@app.get("/health", tags=["system"], summary="Health check")
def health():
    return {"status": "ok"}
