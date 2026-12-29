from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", extra="ignore")

    app_name: str = "Health Tracker API"
    database_url: str = f"sqlite:///{(BACKEND_DIR / 'health_tracker.db').as_posix()}"
    session_cookie_name: str = "ht_session"
    session_days: int = 7
    # Set to true when the app is served over HTTPS.
    cookie_secure: bool = False


settings = Settings()
