"""Borde HTTP (auditoría H-01 y H-03): IP real detrás de un proxy, límite de peticiones compartido
y tamaño máximo del cuerpo."""
import psycopg
import pytest
from starlette.requests import Request

from app.config.entorno import obtener_configuracion
from app.shared.utilidades.ip import obtener_ip

from .conftest import API

DOS_MB = b"x" * (2 * 1024 * 1024)


def _en_trozos(datos: bytes, tamano: int = 64 * 1024):
    """Un generador hace que httpx mande el cuerpo con Transfer-Encoding: chunked, sin Content-Length."""
    for i in range(0, len(datos), tamano):
        yield datos[i:i + tamano]


def _peticion(directa: str | None, xff: list[str] | None = None, otros: dict[str, str] | None = None) -> Request:
    encabezados = [(b"x-forwarded-for", v.encode()) for v in (xff or [])]
    encabezados += [(k.encode(), v.encode()) for k, v in (otros or {}).items()]
    return Request({"type": "http", "headers": encabezados, "client": (directa, 1) if directa else None})


@pytest.fixture
def proxies(monkeypatch):
    def _poner(n: int, encabezado: str | None = None):
        monkeypatch.setattr(obtener_configuracion(), "proxies_confiables", n)
        monkeypatch.setattr(obtener_configuracion(), "encabezado_ip", encabezado)
    return _poner


# --- IP real ----------------------------------------------------------------------------------

def test_sin_proxies_se_ignora_x_forwarded_for(proxies):
    proxies(0)
    assert obtener_ip(_peticion("10.0.0.5", ["1.2.3.4"])) == "10.0.0.5"


def test_con_un_proxy_se_toma_el_ultimo_valor(proxies):
    """El cliente puede inventar el principio de la lista, pero no lo que agregó nuestro proxy."""
    proxies(1)
    assert obtener_ip(_peticion("10.0.0.5", ["6.6.6.6, 200.1.2.3"])) == "200.1.2.3"
    assert obtener_ip(_peticion("10.0.0.5", ["6.6.6.6", "200.1.2.3"])) == "200.1.2.3"


def test_encabezado_de_la_plataforma_tiene_prioridad(proxies):
    """FastAPI Cloud: Cloudflare pone la IP real en cf-connecting-ip; lo que mande el visitante
    en X-Forwarded-For no cuenta."""
    proxies(4, "cf-connecting-ip")
    xff = ["1.2.3.4,201.216.171.53,172.68.12.210, 10.130.2.146, 10.130.30.128"]
    assert obtener_ip(_peticion("1.2.3.4", xff, {"cf-connecting-ip": "201.216.171.53"})) == "201.216.171.53"


def test_sin_el_encabezado_se_usa_el_respaldo(proxies):
    proxies(1, "cf-connecting-ip")
    assert obtener_ip(_peticion("10.0.0.5", ["6.6.6.6, 200.1.2.3"])) == "200.1.2.3"
    assert obtener_ip(_peticion("10.0.0.5", ["6.6.6.6, 200.1.2.3"], {"cf-connecting-ip": "no-es-ip"})) == "200.1.2.3"

def test_valor_que_no_es_ip_se_descarta(proxies):
    proxies(1)
    assert obtener_ip(_peticion("10.0.0.5", ["no-soy-ip"])) == "10.0.0.5"
    assert obtener_ip(_peticion("testclient")) is None


def test_el_limite_es_por_visitante_detras_del_proxy(cliente, proxies):
    """Con el proxy configurado, cada visitante tiene su propio límite (antes era uno para todos)."""
    proxies(1)

    def intento(ip: str, i: int) -> int:
        return cliente.post(f"{API}/auth/iniciar-sesion", headers={"X-Forwarded-For": ip},
                            json={"correo": f"borde{i}@x.com", "contrasena": "mala-123"}).status_code

    assert [intento("200.0.0.1", i) for i in range(10)] == [401] * 10
    assert intento("200.0.0.1", 10) == 429
    assert intento("200.0.0.2", 11) == 401


# --- Límite de peticiones en la base ----------------------------------------------------------

def test_el_contador_vive_en_la_base():
    """Cualquier copia de la API ve el mismo contador: aquí se llama al SP directo, como lo haría otra copia."""
    with psycopg.connect(obtener_configuracion().dsn, autocommit=True) as bd:
        def registrar() -> int:
            return bd.execute("SELECT sp_seguridad_registrar_peticion('prueba:compartido', 2, 60)").fetchone()[0]
        assert registrar() == 0
        assert registrar() == 0
        assert 1 <= registrar() <= 60


# --- Tamaño del cuerpo ------------------------------------------------------------------------

def test_cuerpo_grande_con_content_length(cliente):
    r = cliente.post(f"{API}/auth/iniciar-sesion", content=DOS_MB, headers={"Content-Type": "application/json"})
    assert r.status_code == 413
    assert r.json()["codigo"] == "solicitud_muy_grande"
    assert r.headers["X-Content-Type-Options"] == "nosniff"


def test_cuerpo_grande_en_trozos(cliente):
    """H-03: sin Content-Length también se corta."""
    r = cliente.post(f"{API}/auth/iniciar-sesion", content=_en_trozos(DOS_MB),
                     headers={"Content-Type": "application/json"})
    assert r.status_code == 413
    assert r.json()["codigo"] == "solicitud_muy_grande"


def test_aviso_de_pasarela_grande_en_trozos(cliente):
    """El webhook lee el cuerpo crudo: también tiene tope."""
    r = cliente.post(f"{API}/pagos/avisos/simulada", content=_en_trozos(DOS_MB))
    assert r.status_code == 413


def test_cuerpo_normal_en_trozos_sigue_funcionando(cliente):
    r = cliente.post(f"{API}/auth/iniciar-sesion", content=_en_trozos(b'{"correo": "a@x.com", "contrasena": "mala-123"}'),
                     headers={"Content-Type": "application/json"})
    assert r.status_code == 401
