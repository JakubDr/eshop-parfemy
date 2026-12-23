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
from typing import Literal
from urllib.parse import quote, urlsplit

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

logger = logging.getLogger("eshop.config")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="ignore", hide_input_in_errors=True
    )

    secure_cookies: bool = False
    demo_payments: bool = False
    mail_mode: Literal["disabled", "local", "test", "smtp"] = "disabled"
    public_url: str = ""
    mail_from: str = "velora@example.invalid"
    smtp_host: str = ""
    smtp_port: int = Field(default=465, ge=1, le=65535)
    smtp_user: str = Field(default="", repr=False)
    smtp_password: str = Field(default="", repr=False)

    def over_postu(self):
        if self.mail_mode == "disabled":
            return
        try:
            url = urlsplit(self.public_url)
            port = url.port
        except ValueError:
            raise RuntimeError("Neplatná adresa PUBLIC_URL.") from None
        if (not url.hostname or url.username is not None or url.password is not None
                or port == 0 or url.netloc.endswith(":")
                or url.path or url.query or url.fragment or "\\" in self.public_url
                or any(c.isspace() for c in self.public_url)
                or self.public_url != f"{url.scheme}://{url.netloc}"
                or url.scheme not in ("http", "https")):
            raise RuntimeError("PUBLIC_URL musí být platný původ bez cesty.")
        if self.mail_mode == "smtp":
            if (url.scheme != "https" or not self.smtp_host or not self.smtp_user
                    or not self.smtp_password or self.mail_from.endswith(".invalid")):
                raise RuntimeError("SMTP vyžaduje HTTPS, server, odesílatele a přihlášení.")
        elif url.hostname not in ("127.0.0.1", "localhost", "::1"):
            raise RuntimeError("Lokální zachycení vyžaduje místní PUBLIC_URL.")

    db_host: str = "db"            # v Docker síti má MySQL service jméno `db`
    db_port: int = 3306            # Interní port kontejneru (ne hostitelský 3307!)
    db_name: str = "eshop_parfemy"
    db_user: str = "eshop_app"
    db_password: str = Field(default="", repr=False)
    cors_origins: str = "http://localhost:5173"

    # --- autentizace (JWT) -------------------------------------------------
    # Tajný klíč pro podepisování tokenů – POUZE z prostředí (Secret v K8s).
    # Kdyz není nastaven, vygeneruje se dočasný klíč (tokeny pak přežijí jen
    # běh procesu – to je záměrně bezpečnější default než sdílené heslo v kódu).
    jwt_secret_key: str = Field(default="", repr=False)
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 720  # 12 hodin – rozumná délka pro session bez „věčného“ tokenu

    @property
    def sqlalchemy_url(self) -> str:
        """DSN pro SQLAlchemy + PyMySQL. `charset=utf8mb4` je nutné kvůli
        diakritice (schema je utf8mb4_0900_ai_ci)."""
        return (
            f"mysql+pymysql://{quote(self.db_user, safe='')}:{quote(self.db_password, safe='')}"
            f"@{self.db_host}:{self.db_port}/{self.db_name}?charset=utf8mb4"
        )

    @property
    def cors_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    """Nastavení se nacita jen jednou (lru_cache)."""
    s = Settings()
    s.over_postu()
    if s.secure_cookies and not s.jwt_secret_key.strip():
        raise RuntimeError("Pro HTTPS nastavte sdílený JWT_SECRET_KEY.")
    if not s.jwt_secret_key:
        s.jwt_secret_key = secrets.token_urlsafe(48)
        # Bez hodnoty klíče – do logů nikdy nepiseme tajné údaje.
        logger.warning(
            "JWT_SECRET_KEY není nastaven – vygenerován dočasný klíč pro tento proces. "
            "Tokeny po restartu API propadnou. Pro trvalé nasazení nastav JWT_SECRET_KEY!",
        )
    return s
