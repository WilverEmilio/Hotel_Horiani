"""Reglas de reservaciones y pagos."""
from urllib.parse import parse_qs, urlparse

import pytest

from .conftest import API, dia_futuro, fecha, llave


def _cuerpo(entrada: int, salida: int, tipo: int = 1, **extra) -> dict:
    return {"idHotel": 1, "fechaEntrada": fecha(entrada), "fechaSalida": fecha(salida),
            "habitaciones": [{"idTipoHabitacion": tipo, "huespedes": 1}], **extra}


def test_maximo_30_noches(cliente, sesion):
    r = cliente.post(f"{API}/reservaciones", headers={**sesion("cliente@horiani.test"), **llave()},
                     json=_cuerpo(200, 231))
    assert r.status_code == 422
    assert r.json()["codigo"] == "demasiadas_noches"


def test_maximo_365_dias_de_anticipacion(cliente, sesion):
    r = cliente.post(f"{API}/reservaciones", headers={**sesion("cliente@horiani.test"), **llave()},
                     json=_cuerpo(366, 367))
    assert r.status_code == 422
    assert r.json()["codigo"] == "fecha_muy_lejana"


def test_la_misma_llave_no_crea_dos_reservaciones(cliente, sesion):
    recepcion = sesion("recepcion@horiani.test")
    encabezados = {**recepcion, **llave()}
    dia = dia_futuro()
    primera = cliente.post(f"{API}/reservaciones", headers=encabezados, json=_cuerpo(dia, dia + 1, idCliente=24))
    segunda = cliente.post(f"{API}/reservaciones", headers=encabezados, json=_cuerpo(dia, dia + 1, idCliente=24))
    assert primera.status_code == segunda.status_code == 201, primera.text
    id_reservacion = primera.json()["datos"]["idReservacion"]
    assert segunda.json()["datos"]["idReservacion"] == id_reservacion
    assert segunda.json()["datos"]["yaExistia"] is True
    cliente.post(f"{API}/reservaciones/{id_reservacion}/cancelar", headers=recepcion,
                 json={"motivo": "Prueba automática"})


def test_cliente_no_puede_tener_mas_de_2_pendientes(cliente, sesion):
    encabezados = sesion("cliente30@correo.test")
    creadas = []
    try:
        for _ in range(2):
            dia = dia_futuro()
            r = cliente.post(f"{API}/reservaciones", headers={**encabezados, **llave()}, json=_cuerpo(dia, dia + 1))
            assert r.status_code == 201, r.text
            creadas.append(r.json()["datos"]["idReservacion"])
        dia = dia_futuro()
        r = cliente.post(f"{API}/reservaciones", headers={**encabezados, **llave()}, json=_cuerpo(dia, dia + 1))
        assert r.status_code == 409
        assert r.json()["codigo"] == "demasiadas_pendientes"
    finally:   # se cancelan para que la prueba se pueda repetir enseguida
        for id_reservacion in creadas:
            cliente.post(f"{API}/reservaciones/{id_reservacion}/cancelar", headers=encabezados,
                         json={"motivo": "Prueba automática"})


def test_pago_en_linea_con_la_pasarela_simulada(cliente, sesion):
    encabezados = sesion("cliente31@correo.test")
    dia = dia_futuro()
    r = cliente.post(f"{API}/reservaciones", headers={**encabezados, **llave()}, json=_cuerpo(dia, dia + 2, tipo=3))
    assert r.status_code == 201, r.text
    id_reservacion = r.json()["datos"]["idReservacion"]

    r = cliente.post(f"{API}/reservaciones/{id_reservacion}/pagos/anticipo", headers={**encabezados, **llave()})
    assert r.status_code == 201, r.text
    url = urlparse(r.json()["datos"]["urlPago"])
    datos = {k: v[0] for k, v in parse_qs(url.query).items()}

    # El "banco" aprueba: la página simulada envía el aviso firmado y redirige a la web
    r = cliente.post(f"{API}/pasarela-simulada/pagar", data={**datos, "decision": "aprobar"}, follow_redirects=False)
    assert r.status_code == 303
    destino = urlparse(r.headers["location"])
    assert destino.path.endswith("/mis-reservaciones/detalle")
    assert parse_qs(destino.query) == {"id": [str(id_reservacion)], "pago": ["aprobado"]}

    r = cliente.get(f"{API}/reservaciones/{id_reservacion}", headers=encabezados)
    assert r.json()["datos"]["estado"] == "confirmada"


def test_aviso_de_pago_sin_firma_se_rechaza(cliente):
    r = cliente.post(f"{API}/pagos/avisos/simulada", content=b'{"id_pago": 1, "aprobado": true}')
    assert r.status_code == 400
    assert r.json()["codigo"] == "firma_invalida"


# Recepción de cada hotel (datos de prueba): se busca uno con una habitación libre hoy
RECEPCIONES = {1: "recepcion@horiani.test", 2: "recepcion.sede2@horiani.test",
               3: "recepcion.sede3@horiani.test", 4: "recepcion.sede4@horiani.test"}


def _habitacion_libre_hoy(cliente, sesion):
    for id_hotel, correo in RECEPCIONES.items():
        encabezados = sesion(correo)
        disponibles = {h["idHabitacion"]: h["idTipoHabitacion"] for h in cliente.get(
            f"{API}/habitaciones?idHotel={id_hotel}&estado=disponible&registrosPorPagina=100", headers=encabezados
        ).json()["datos"]["items"]}
        for tipo in sorted(set(disponibles.values())):
            r = cliente.get(f"{API}/publico/hoteles/{id_hotel}/tipos-habitacion/{tipo}/habitaciones-libres"
                            f"?fechaEntrada={fecha(0)}&fechaSalida={fecha(1)}")
            for h in r.json()["datos"]:
                if h["idHabitacion"] in disponibles:
                    return id_hotel, encabezados, tipo, h["idHabitacion"]
    return None


def test_ciclo_completo_en_recepcion(cliente, sesion):
    """Reservar hoy → anticipo → check-in → no sale con saldo → paga → check-out."""
    libre = _habitacion_libre_hoy(cliente, sesion)
    if libre is None:
        pytest.skip("Hoy no hay habitaciones libres y disponibles en ningún hotel")
    id_hotel, recepcion, tipo, habitacion = libre

    r = cliente.post(f"{API}/reservaciones", headers={**recepcion, **llave()}, json={
        "idHotel": id_hotel, "idCliente": 25, "fechaEntrada": fecha(0), "fechaSalida": fecha(1),
        "habitaciones": [{"idTipoHabitacion": tipo, "idHabitacion": habitacion, "huespedes": 1}]})
    assert r.status_code == 201, r.text
    reservacion = r.json()["datos"]
    rid = reservacion["idReservacion"]

    r = cliente.post(f"{API}/reservaciones/{rid}/pagos", headers={**recepcion, **llave()},
                     json={"tipo": "anticipo", "metodo": "efectivo", "monto": reservacion["montoAnticipo"]})
    assert r.status_code == 201, r.text
    assert cliente.post(f"{API}/reservaciones/{rid}/checkin", headers=recepcion).status_code == 200

    r = cliente.post(f"{API}/reservaciones/{rid}/checkout", headers=recepcion)
    assert r.status_code == 409
    assert r.json()["codigo"] == "saldo_pendiente"

    pagos = cliente.get(f"{API}/reservaciones/{rid}/pagos", headers=recepcion).json()["datos"]
    saldo = pagos[0]["saldo"]   # cada fila trae el total, lo pagado y el saldo de la reservación
    r = cliente.post(f"{API}/reservaciones/{rid}/pagos", headers={**recepcion, **llave()},
                     json={"tipo": "saldo", "metodo": "tarjeta_en_hotel", "monto": saldo})
    assert r.status_code == 201, r.text

    r = cliente.post(f"{API}/reservaciones/{rid}/checkout", headers=recepcion)
    assert r.status_code == 200, r.text
    assert r.json()["datos"]["estado"] == "finalizada"