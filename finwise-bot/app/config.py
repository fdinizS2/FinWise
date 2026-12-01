import os
from dataclasses import dataclass

try:
    from dotenv import load_dotenv

    load_dotenv()
except ImportError:  # python-dotenv é opcional nos testes
    pass


@dataclass(frozen=True)
class Settings:
    verify_token: str = os.getenv("WHATSAPP_VERIFY_TOKEN", "")
    access_token: str = os.getenv("WHATSAPP_ACCESS_TOKEN", "")
    phone_number_id: str = os.getenv("WHATSAPP_PHONE_NUMBER_ID", "")
    app_secret: str = os.getenv("META_APP_SECRET", "")
    twilio_auth_token: str = os.getenv("TWILIO_AUTH_TOKEN", "")
    # URL pública EXATA configurada no Twilio (ex.: https://abc.ngrok-free.app/twilio/webhook)
    twilio_webhook_url: str = os.getenv("TWILIO_WEBHOOK_URL", "")
    # Usuários criados na inicialização (útil no deploy, onde o disco é efêmero): "Ana:5511999998888;Beto:5511988887777"
    seed_users: str = os.getenv("SEED_USERS", "")
    graph_version: str = os.getenv("GRAPH_API_VERSION", "v21.0")
    db_path: str = os.getenv("DB_PATH", "finwise.db")
    timezone: str = os.getenv("TZ_APP", "America/Sao_Paulo")
    dev_mode: bool = os.getenv("DEV_MODE", "0") == "1"


settings = Settings()
