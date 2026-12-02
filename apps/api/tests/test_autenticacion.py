"""Inicio de sesión, tokens y sesiones."""
from .conftest import API, CONTRASENA


def test_sin_token_responde_401(cliente):
    r = cliente.get(f"{API}/auth/perfil")
    assert r.status_code == 401
    assert r.json()["codigo"] == "no_autenticado"


def test_token_inventado_responde_401(cliente):
    r = cliente.get(f"{API}/auth/perfil", headers={"Authorization": "Bearer esto.no.es.un.jwt"})
    assert r.status_code == 401


def test_inicio_de_sesion_correcto(cliente, sesion):
    r = cliente.get(f"{API}/auth/perfil", headers=sesion("admin@horiani.test"))
    assert r.status_code == 200
    assert r.json()["datos"]["rol"] == "administrador"


def test_contrasena_incorrecta_y_correo_inexistente_responden_igual(cliente):
    """S-09: no se puede saber si un correo está registrado."""
    existe = cliente.post(f"{API}/auth/iniciar-sesion", json={"correo": "admin@horiani.test", "contrasena": "mala-123"})
    no_existe = cliente.post(f"{API}/auth/iniciar-sesion", json={"correo": "nadie@x.com", "contrasena": "mala-123"})
    assert existe.status_code == no_existe.status_code == 401
    assert existe.json() == no_existe.json()


def test_limite_de_inicio_de_sesion_por_ip(cliente):
    """A-02: 10 intentos por minuto por IP; el 11.º responde 429."""
    codigos = [
        cliente.post(f"{API}/auth/iniciar-sesion", json={"correo": f"nadie{i}@x.com", "contrasena": "mala-123"}).status_code
        for i in range(11)
    ]
    assert codigos[:10] == [401] * 10
    assert codigos[10] == 429


def test_refresh_token_rota_y_detecta_reutilizacion(cliente):
    """Móvil: cada renovación entrega uno nuevo; usar uno viejo cierra todas las sesiones."""
    r = cliente.post(f"{API}/auth/iniciar-sesion", headers={"X-Cliente": "movil"},
                     json={"correo": "cliente20@correo.test", "contrasena": CONTRASENA})
    viejo = r.json()["datos"]["refreshToken"]

    r = cliente.post(f"{API}/auth/renovar", json={"refreshToken": viejo})
    assert r.status_code == 200
    nuevo = r.json()["datos"]["refreshToken"]
    assert nuevo != viejo

    assert cliente.post(f"{API}/auth/renovar", json={"refreshToken": viejo}).status_code == 401   # reutilizado
    assert cliente.post(f"{API}/auth/renovar", json={"refreshToken": nuevo}).status_code == 401   # sesión cerrada


def test_la_cookie_nunca_se_convierte_en_refresh_en_el_cuerpo(cliente):
    """S-04: con la cookie, X-Cliente: movil no saca el refresh token al JSON."""
    cliente.cookies.clear()
    r = cliente.post(f"{API}/auth/iniciar-sesion", json={"correo": "cliente21@correo.test", "contrasena": CONTRASENA})
    assert "refreshToken" not in r.json()["datos"]

    r = cliente.post(f"{API}/auth/renovar", headers={"X-Cliente": "movil"})
    assert r.status_code == 200
    assert "refreshToken" not in r.json()["datos"]
    cliente.cookies.clear()