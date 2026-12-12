"""Formulario de contacto (RN-13): envío público con protección contra spam y bandeja del panel."""
import uuid

import pytest

from app.config.entorno import obtener_configuracion
from app.modulos.contacto.servicios import contacto_servicio

from .conftest import API

URL = f"{API}/publico/contacto"


def _mensaje(**cambios) -> dict:
    """Un mensaje válido con un texto único, para encontrarlo después en la bandeja."""
    datos = {
        "idHotel": 1,
        "nombre": "Ana López",
        "correo": f"ana.{uuid.uuid4().hex[:8]}@correo.com",
        "telefono": "5555-1234",
        "asunto": "reservacion",
        "mensaje": f"Quisiera saber si tienen parqueo. Ref {uuid.uuid4().hex}",
    }
    datos.update(cambios)
    return datos


@pytest.fixture
def ip_propia(monkeypatch):
    """Cada envío llega con la IP que se le pase en cf-connecting-ip, para probar los límites
    por IP y por correo por separado."""
    monkeypatch.setattr(obtener_configuracion(), "encabezado_ip", "cf-connecting-ip")
    return lambda ip: {"cf-connecting-ip": ip}


def _en_bandeja(cliente, sesion, id_hotel: int, texto: str) -> dict | None:
    r = cliente.get(f"{API}/contacto/mensajes?idHotel={id_hotel}&registrosPorPagina=100",
                    headers=sesion("admin@horiani.test"))
    assert r.status_code == 200, r.text
    return next((m for m in r.json()["datos"]["items"] if m["mensaje"] == texto), None)


# --- Envío público ------------------------------------------------------------------------------

def test_mensaje_valido_llega_a_la_bandeja_del_hotel(cliente, sesion):
    datos = _mensaje()
    r = cliente.post(URL, json=datos)
    assert r.status_code == 201, r.text
    assert r.json()["datos"] is None   # no se devuelve el id: el visitante no lo necesita

    m = _en_bandeja(cliente, sesion, 1, datos["mensaje"])
    assert m is not None
    assert m["estado"] == "nuevo" and m["correo"] == datos["correo"] and m["atendidoPor"] is None


@pytest.mark.parametrize("cambio", [
    {"nombre": "A"},
    {"correo": "no-es-correo"},
    {"telefono": "abc"},
    {"asunto": "spam"},
    {"mensaje": "corto"},
    {"mensaje": "x" * 2001},
    {"otroCampo": "x"},
])
def test_datos_invalidos_responden_400(cliente, cambio):
    assert cliente.post(URL, json=_mensaje(**cambio)).status_code == 400


def test_hotel_inexistente_responde_404(cliente):
    r = cliente.post(URL, json=_mensaje(idHotel=999999))
    assert r.status_code == 404 and r.json()["codigo"] == "hotel_no_encontrado"


def test_campo_trampa_finge_exito_y_no_guarda(cliente, sesion):
    datos = _mensaje(sitioWeb="http://spam.example")
    assert cliente.post(URL, json=datos).status_code == 201
    assert _en_bandeja(cliente, sesion, 1, datos["mensaje"]) is None


def test_turnstile_rechazado_responde_400(cliente, monkeypatch):
    async def _rechazar(token, ip):
        return False
    monkeypatch.setattr(contacto_servicio, "verificar_turnstile", _rechazar)
    r = cliente.post(URL, json=_mensaje(tokenTurnstile="token-falso"))
    assert r.status_code == 400 and r.json()["codigo"] == "verificacion_fallida"


def test_sin_token_turnstile_y_con_secreto_se_rechaza(cliente, monkeypatch):
    """Con TURNSTILE_SECRETO puesto, un envío sin token no llega a consultar a Cloudflare."""
    from pydantic import SecretStr
    monkeypatch.setattr(obtener_configuracion(), "turnstile_secreto", SecretStr("secreto-de-prueba"))
    r = cliente.post(URL, json=_mensaje())
    assert r.status_code == 400 and r.json()["codigo"] == "verificacion_fallida"


def test_limite_de_5_por_hora_por_ip(cliente, ip_propia):
    for _ in range(5):
        assert cliente.post(URL, json=_mensaje(), headers=ip_propia("203.0.113.10")).status_code == 201
    r = cliente.post(URL, json=_mensaje(), headers=ip_propia("203.0.113.10"))
    assert r.status_code == 429 and "Retry-After" in r.headers
    # Otra IP sigue pudiendo escribir.
    assert cliente.post(URL, json=_mensaje(), headers=ip_propia("203.0.113.11")).status_code == 201


def test_limite_de_5_por_dia_por_correo(cliente, ip_propia):
    correo = f"insistente.{uuid.uuid4().hex[:8]}@correo.com"
    for i in range(5):
        r = cliente.post(URL, json=_mensaje(correo=correo), headers=ip_propia(f"198.51.100.{i + 1}"))
        assert r.status_code == 201, r.text
    # Mismo correo desde otra IP (y en mayúsculas): ya no.
    r = cliente.post(URL, json=_mensaje(correo=correo.upper()), headers=ip_propia("198.51.100.99"))
    assert r.status_code == 429


# --- Bandeja del panel --------------------------------------------------------------------------

@pytest.mark.parametrize(("usuario", "id_hotel"), [
    ("recepcion@horiani.test", 1),      # operador: sin permiso
    ("oficinista@horiani.test", 2),     # oficinista del hotel 1 viendo el hotel 2
    ("cliente@horiani.test", 1),
])
def test_quien_no_debe_no_ve_la_bandeja(cliente, sesion, usuario, id_hotel):
    r = cliente.get(f"{API}/contacto/mensajes?idHotel={id_hotel}", headers=sesion(usuario))
    assert r.status_code == 403, r.text


def test_sin_sesion_no_hay_bandeja(cliente):
    assert cliente.get(f"{API}/contacto/mensajes?idHotel=1").status_code == 401


def test_oficinista_atiende_un_mensaje_y_queda_registrado(cliente, sesion):
    datos = _mensaje()
    assert cliente.post(URL, json=datos).status_code == 201
    m = _en_bandeja(cliente, sesion, 1, datos["mensaje"])
    url = f"{API}/contacto/mensajes/{m['idMensajeContacto']}/estado"

    oficinista = sesion("oficinista@horiani.test")
    assert cliente.patch(url, json={"estado": "leido"}, headers=oficinista).status_code == 200
    assert cliente.patch(url, json={"estado": "respondido"}, headers=oficinista).status_code == 200
    assert cliente.patch(url, json={"estado": "nuevo"}, headers=oficinista).status_code == 400

    m = _en_bandeja(cliente, sesion, 1, datos["mensaje"])
    assert m["estado"] == "respondido" and m["atendidoPor"] == "oficinista@horiani.test"

    r = cliente.get(f"{API}/bitacora?entidad=mensaje_contacto&idRegistro={m['idMensajeContacto']}",
                    headers=sesion("admin@horiani.test"))
    assert r.status_code == 200, r.text
    cambios = sorted((b["valorAnterior"]["estado"], b["valorNuevo"]["estado"]) for b in r.json()["datos"]["items"])
    assert cambios == [("leido", "respondido"), ("nuevo", "leido")]


def test_mensaje_de_otro_hotel_responde_404(cliente, sesion):
    datos = _mensaje(idHotel=2)
    assert cliente.post(URL, json=datos).status_code == 201
    m = _en_bandeja(cliente, sesion, 2, datos["mensaje"])
    r = cliente.patch(f"{API}/contacto/mensajes/{m['idMensajeContacto']}/estado",
                      json={"estado": "leido"}, headers=sesion("oficinista@horiani.test"))
    assert r.status_code == 404