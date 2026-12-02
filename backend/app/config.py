from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "sqlite:///./medvision.db"
    secret_key: str = "dev-only-insecure-key"
    access_token_expire_minutes: int = 480
    cors_origins: str = "http://localhost:5173"
    upload_dir: str = "./data/uploads"
    model_dir: str = "./models"
    max_upload_mb: int = 25
    allow_demo_mode: bool = True

    @property
    def cors_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def upload_path(self) -> Path:
        p = Path(self.upload_dir)
        p.mkdir(parents=True, exist_ok=True)
        return p

    @property
    def model_path(self) -> Path:
        p = Path(self.model_dir)
        p.mkdir(parents=True, exist_ok=True)
        return p


settings = Settings()
