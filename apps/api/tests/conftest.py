"""Configuración común de las pruebas.

Las pruebas son de INTEGRACIÓN: llaman a la API de verdad (con TestClient) y la API llama a los
stored procedures de la base de datos de desarrollo. Necesitan:
  - la base encendida (docker compose up -d) y creada con CARGAR_DATOS_PRUEBA=true;
  - el .env de la raíz (el mismo que usa la API).

Cada prueba crea sus propios datos con fechas lejanas y valores únicos, así que se pueden correr
muchas veces sin recrear la base.
"""
import datetime as dt
import random
import uuid

import psycopg
import pytest
from fastapi.testclient import TestClient
from psycopg.conninfo import make_conninfo
from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.config.entorno import RAIZ_REPO, obtener_configuracion
from app.main import app

CONTRASENA = obtener_configuracion().contrasena_datos_prueba.get_secret_value()
API = "/api/v1"


@pytest.fixture(scope="session")
def cliente():
    """Un solo TestClient para todas las pruebas. El `with` ejecuta el ciclo de vida de la API
    (abre la base y pone las contraseñas de prueba). Se usa la IP 127.0.0.1 porque la base guarda
    la IP en la bitácora como tipo inet, y el valor por defecto de TestClient ('testclient') no lo es."""
    with TestClient(app, client=("127.0.0.1", 50000)) as c:
        yield c


class _Duenio(BaseSettings):
    """Usuario dueño de la base (POSTGRES_USER del .env). Solo lo usan las pruebas, para vaciar el
    contador de peticiones: el usuario de la API no puede tocar tablas."""
    model_config = SettingsConfigDict(env_file=RAIZ_REPO / ".env", env_file_encoding="utf-8", extra="ignore")
    postgres_user: str
    postgres_password: SecretStr = SecretStr("")


@pytest.fixture(scope="session")
def _bd_duenio():
    conf, duenio = obtener_configuracion(), _Duenio()
    dsn = make_conninfo(host=conf.db_host, port=conf.postgres_port, dbname=conf.postgres_db,
                        user=duenio.postgres_user, password=duenio.postgres_password.get_secret_value())
    with psycopg.connect(dsn, autocommit=True) as conexion:
        yield conexion


@pytest.fixture(autouse=True)
def _sin_limites(_bd_duenio):
    """Cada prueba empieza con el contador de peticiones en cero."""
    _bd_duenio.execute("TRUNCATE limite_peticion")
    yield


_tokens: dict[str, str] = {}


@pytest.fixture
def sesion(cliente):
    """sesion("recepcion@horiani.test") -> encabezados con el token. Inicia sesión una sola vez por usuario."""
    def _sesion(correo: str) -> dict[str, str]:
        if correo not in _tokens:
            r = cliente.post(f"{API}/auth/iniciar-sesion", json={"correo": correo, "contrasena": CONTRASENA})
            assert r.status_code == 200, r.text
            _tokens[correo] = r.json()["datos"]["accessToken"]
        return {"Authorization": f"Bearer {_tokens[correo]}"}
    return _sesion


def llave() -> dict[str, str]:
    """Encabezado Idempotency-Key nuevo."""
    return {"Idempotency-Key": str(uuid.uuid4())}


def fecha(dias: int) -> str:
    """Fecha de hoy + `dias`, en texto."""
    return (dt.date.today() + dt.timedelta(days=dias)).isoformat()


def dia_futuro() -> int:
    """Un día al azar entre 100 y 330 días adelante: así las pruebas repetidas no chocan con las
    reservaciones que crearon antes (que siguen apartando habitaciones hasta 15 minutos)."""
    return random.randint(100, 330)