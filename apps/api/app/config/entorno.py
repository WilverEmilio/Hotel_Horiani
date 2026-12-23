from functools import lru_cache
from pathlib import Path
from typing import Literal

from psycopg.conninfo import make_conninfo
from pydantic import SecretStr, model_validator, Field
from pydantic_settings import BaseSettings, SettingsConfigDict

_ESTE_ARCHIVO = Path(__file__).resolve()
RAIZ_REPO = _ESTE_ARCHIVO.parents[4] if len(_ESTE_ARCHIVO.parents) > 4 else _ESTE_ARCHIVO.parents[-1]

class Configuracion(BaseSettings):
    model_config = SettingsConfigDict(
        env_file = RAIZ_REPO / '.env',
        env_file_encoding = 'utf-8', 
        extra = 'ignore',
    )
    
    entorno: Literal['desarrollo', 'produccion', 'pruebas'] = 'desarrollo'
    
    db_host: str = '127.0.0.1'
    postgres_port: int = 5432
    postgres_db: str = 'hotel_horiani'
    api_db_user: str
    api_db_password: SecretStr
    ops_db_user: str | None = None
    ops_db_password: SecretStr = SecretStr('')
    db_pool_min: int = 2
    db_pool_max: int = 10
    
    proxies_confiables: int = 0
    encabezado_ip: str | None = None
    
    origenes_cors: str = "http://localhost:4321,http://localhost:5173"
    
    url_api: str = 'http://localhost:8000'
    pasarela: Literal['simulada', 'ninguna'] = 'simulada'
    pasarela_secreto_webhook: SecretStr = SecretStr('')
    
    jwt_secreto: SecretStr
    jwt_minutos_acceso: int = 15
    refresh_dias: int = 7
    
    cookie_nombre: str = 'horiani_refresh'
    cookie_dominio: str | None = None
    cookie_segura: bool = False
    cookie_samesite: Literal['lax', 'strict', 'none'] = 'lax'
    
    url_web: str = 'http://localhost:4321'
    turnstile_secreto: SecretStr = SecretStr('') 
    version_terminos: str = Field('2026-12', pattern=r'^[0-9A-Za-z.\-]{1,20}$')
    version_privacidad: str = Field('2026-12', pattern=r'^[0-9A-Za-z.\-]{1,20}$')
    enlace_contrasena_horas: int = 24
    tareas_activas: bool = True
    
    cargar_datos_prueba: bool = False
    contrasena_datos_prueba: SecretStr = SecretStr('')
    
    @model_validator(mode="after")
    def _validar(self):
        if len(self.jwt_secreto.get_secret_value()) < 32:
            raise ValueError("JWT_SECRETO debe tener al menos 32 caracteres")
        if self.entorno == "produccion" and not self.cookie_segura:
            raise ValueError("En producción COOKIE_SEGURA debe ser true")
        if self.cookie_samesite == "none" and not self.cookie_segura:
            raise ValueError("COOKIE_SAMESITE=none requiere COOKIE_SEGURA=true")
        if self.cookie_dominio == '':
            self.cookie_dominio = None
        if self.entorno == 'produccion' and self.pasarela == 'simulada':
            raise ValueError('La pasarela simulada no se permite en producción')
        if (self.entorno != 'desarrollo' and self.pasarela != 'ninguna'
                and not self.pasarela_secreto_webhook.get_secret_value()):
            raise ValueError('Fuera de desarrollo PASARELA_SECRETO_WEBHOOK es obligatorio')
        if self.encabezado_ip  == '':
            self.encabezado_ip = None
        if self.entorno == 'produccion' and not self.turnstile_secreto.get_secret_value():
            raise ValueError('En producción TURNSTILE_SECRETO es obligatorio (formulario de contacto)')
        if not 0 <= self.proxies_confiables <= 5:
            raise ValueError('PROXIES_CONFIABLES debe estar entre 0 y 5')
        if '*' in self.lista_origenes:
            raise ValueError("ORIGENES_CORS no puede ser '*': la API usa cookies con credenciales")
        if self.entorno == 'produccion' and any(not o.startswith('https://') for o in self.lista_origenes):
            raise ValueError('En producción todos los ORIGENES_CORS deben usar https://')
        return self
    
    @property
    def dsn(self) -> str: 
        return make_conninfo(
            host = self.db_host,
            port = self.postgres_port,
            dbname = self.postgres_db,
            user = self.api_db_user,
            password = self.api_db_password.get_secret_value(),
            application_name = 'horiani_api',
        )
        
    @property
    def dsn_ops(self) -> str | None:
        """Conexión con el usuario de aprovisionamiento, o None si no está configurado."""
        if not self.ops_db_user or not self.ops_db_password.get_secret_value():
            return None
        return make_conninfo(
            host = self.db_host,
            port = self.postgres_port,
            dbname = self.postgres_db,
            user = self.ops_db_user,
            password = self.ops_db_password.get_secret_value(),
            application_name = 'horiani_semillas',
        )

    @property
    def lista_origenes(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.origenes_cors.split(",") if o.strip()]

    @property
    def es_desarrollo(self) -> bool:
        return self.entorno in ("desarrollo", "pruebas")
        
@lru_cache
def obtener_configuracion() -> Configuracion:
    return Configuracion() 