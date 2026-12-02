"""Cada rol solo puede hacer lo que le permite su rol, y solo en sus hoteles."""
import pytest

from .conftest import API, fecha

PERIODO = f"fechaDesde={fecha(-30)}&fechaHasta={fecha(0)}"

# (usuario, método, ruta, cuerpo) -> debe responder 403
SIN_PERMISO = [
    ("oficinista@horiani.test", "GET", "/bitacora", None),
    ("oficinista@horiani.test", "PUT", "/contenido",
     {"pagina": "inicio", "seccion": "s", "clave": "k", "tipo": "texto", "valor": "x"}),
    ("oficinista@horiani.test", "GET", f"/reportes/ingresos?{PERIODO}", None),       # consolidado: solo admin
    ("recepcion@horiani.test", "GET", f"/reportes/ingresos?idHotel=1&{PERIODO}", None),
    ("recepcion@horiani.test", "GET", "/empleados?idHotel=1", None),
    ("recepcion@horiani.test", "GET", "/lavanderia/lotes?idHotel=1", None),
    ("recepcion@horiani.test", "PATCH", "/clientes/1/activo", {"activo": True}),        # S-07
    ("recepcion@horiani.test", "POST", "/inventario/articulos",
     {"idHotel": 1, "idCategoriaArticulo": 1, "nombre": "x", "clase": "insumo", "unidadMedida": "u"}),
    ("limpieza@horiani.test", "PATCH", "/mantenimiento/reportes/1/estado", {"estado": "en_proceso"}),
    ("lavanderia@horiani.test", "GET", "/limpieza/tareas?idHotel=1", None),
    ("cliente@horiani.test", "GET", "/clientes", None),
    ("cliente@horiani.test", "GET", "/cupones", None),
    ("cliente@horiani.test", "GET", "/pagos?idHotel=1", None),
    ("recepcion.sede2@horiani.test", "GET", "/habitaciones?idHotel=1", None),             # otro hotel
]


@pytest.mark.parametrize(("usuario", "metodo", "ruta", "cuerpo"), SIN_PERMISO)
def test_rol_sin_permiso_recibe_403(cliente, sesion, usuario, metodo, ruta, cuerpo):
    r = cliente.request(metodo, f"{API}{ruta}", headers=sesion(usuario), json=cuerpo)
    assert r.status_code == 403, r.text


@pytest.mark.parametrize(("usuario", "ruta"), [
    ("admin@horiani.test", f"/reportes/ingresos?{PERIODO}"),         # admin sí ve el consolidado
    ("oficinista@horiani.test", f"/reportes/ingresos?idHotel=1&{PERIODO}"),
    ("recepcion.sede2@horiani.test", "/habitaciones?idHotel=2"),     # su propio hotel
])
def test_rol_con_permiso_recibe_200(cliente, sesion, usuario, ruta):
    assert cliente.get(f"{API}{ruta}", headers=sesion(usuario)).status_code == 200