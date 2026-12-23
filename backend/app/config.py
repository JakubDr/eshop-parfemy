"""
Konfigurace aplikace VÝMĚNĚ z environment promennych (ne z kódu!).

V Docker Compose jsou hodnoty nastaveny přes `environment:` (Compose je
načte z kořenového .env). Lokalně bez Dockeru muze vyvojář vytvořit
`backend/.env` se stejnymi nazvy promennych.

Proměnné (Compose prefixuje stejne nazvy):
  DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD, CORS_ORIGINS,
  JWT_SECRET_KEY, JWT_EXPIRE_MINUTES
"""
import logging
import secrets
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict

logger = logging.getLogger("eshop.config")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="ignore"
    )

    demo_payments: bool = False
    db_host: str = "db"            # v Docker síti má MySQL service jméno `db`
    db_port: int = 3306            # Interní port kontejneru (ne hostitelský 3307!)
    db_name: str = "eshop_parfemy"
    db_user: str = "eshop_app"
    db_password: str = ""          # Jen z .env / Secretu, nikdy ne do kódu
    cors_origins: str = "http://localhost:5173"

    # --- autentizace (JWT) -------------------------------------------------
    # Tajný klíč pro podepisování tokenů – POUZE z prostředí (Secret v K8s).
    # Kdyz není nastaven, vygeneruje se dočasný klíč (tokeny pak přežijí jen
    # běh procesu – to je záměrně bezpečnější default než sdílené heslo v kódu).
    jwt_secret_key: str = ""
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 720  # 12 hodin – rozumná délka pro session bez „věčného“ tokenu

    @property
    def sqlalchemy_url(self) -> str:
        """DSN pro SQLAlchemy + PyMySQL. `charset=utf8mb4` je nutné kvůli
        diakritice (schema je utf8mb4_0900_ai_ci)."""
        return (
            f"mysql+pymysql://{self.db_user}:{self.db_password}"
            f"@{self.db_host}:{self.db_port}/{self.db_name}?charset=utf8mb4"
        )

    @property
    def cors_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    """Nastavení se nacita jen jednou (lru_cache)."""
    s = Settings()
    if not s.jwt_secret_key:
        s.jwt_secret_key = secrets.token_urlsafe(48)
        # Bez hodnoty klíče – do logů nikdy nepiseme tajné údaje.
        logger.warning(
            "JWT_SECRET_KEY není nastaven – vygenerován dočasný klíč pro tento proces. "
            "Tokeny po restartu API propadnou. Pro trvalé nasazení nastav JWT_SECRET_KEY!",
        )
    return s
