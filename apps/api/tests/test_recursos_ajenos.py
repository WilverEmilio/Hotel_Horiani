"""IDOR / BOLA: nadie puede ver ni tocar lo que no es suyo cambiando un id en la URL."""
import pytest

from .conftest import API, dia_futuro, fecha, llave


@pytest.fixture
def reservacion_de_otro(cliente, sesion):
    """Reservación de otro cliente (id 23), creada por recepción. Al terminar la prueba se cancela."""
    recepcion = sesion("recepcion@horiani.test")
    dia = dia_futuro()
    r = cliente.post(f"{API}/reservaciones", headers={**recepcion, **llave()}, json={
        "idHotel": 1, "idCliente": 23, "fechaEntrada": fecha(dia), "fechaSalida": fecha(dia + 1),
        "habitaciones": [{"idTipoHabitacion": 1, "huespedes": 1}]})
    assert r.status_code == 201, r.text
    id_reservacion = r.json()["datos"]["idReservacion"]
    yield id_reservacion
    cliente.post(f"{API}/reservaciones/{id_reservacion}/cancelar", headers=recepcion,
                 json={"motivo": "Prueba automática"})


@pytest.mark.parametrize(("metodo", "ruta", "cuerpo"), [
    ("GET", "/reservaciones/{id}", None),
    ("GET", "/reservaciones/{id}/pagos", None),
    ("POST", "/reservaciones/{id}/cancelar", {"motivo": "No es mía"}),
])
def test_cliente_no_ve_reservaciones_ajenas(cliente, sesion, reservacion_de_otro, metodo, ruta, cuerpo):
    r = cliente.request(metodo, f"{API}{ruta.format(id=reservacion_de_otro)}",
                        headers=sesion("cliente@horiani.test"), json=cuerpo)
    assert r.status_code == 404, r.text     # 404 y no 403: ni siquiera se confirma que existe


def test_recepcion_de_otro_hotel_no_ve_la_reservacion(cliente, sesion, reservacion_de_otro):
    r = cliente.get(f"{API}/reservaciones/{reservacion_de_otro}", headers=sesion("recepcion.sede2@horiani.test"))
    assert r.status_code in (403, 404)


def test_cliente_no_ve_datos_de_otro_cliente(cliente, sesion):
    assert cliente.get(f"{API}/clientes/2", headers=sesion("cliente@horiani.test")).status_code == 404