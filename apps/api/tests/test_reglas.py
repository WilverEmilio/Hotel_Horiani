"""Reglas de la ronda 1 de la auditoría del 1 dic 2026: H-05 (tipo de habitación), H-16 (tareas
programadas con varias copias de la API) y H-24 (claims del JWT)."""
from datetime import UTC, datetime, timedelta

import jwt
import psycopg
import pytest

from app.config.entorno import obtener_configuracion

from .conftest import API

ADMIN = "admin@horiani.test"


@pytest.fixture
def bd_api():
    """Conexión con el usuario de la API (solo puede ejecutar stored procedures)."""
    with psycopg.connect(obtener_configuracion().dsn, autocommit=True) as conexion:
        yield conexion

def _token(**cambios) -> str:
    ahora = datetime.now(UTC)
    carga = {"sub": "1", "rol": "administrador", "iss": "horiani-api", "aud": "horiani", "typ": "acceso",
             "iat": ahora, "exp": ahora + timedelta(minutes=5)}
    carga.update(cambios)
    carga = {k: v for k, v in carga.items() if v is not None}
    return jwt.encode(carga, obtener_configuracion().jwt_secreto.get_secret_value(), algorithm="HS256")


@pytest.mark.parametrize("cambio", [{"rol": None}, {"aud": None}, {"aud": "otra-app"}, {"iat": None}])
def test_token_incompleto_da_401(cliente, cambio):
    """Antes, un token firmado pero sin 'rol' daba 500 (KeyError). Ahora 401, igual que uno inventado."""
    r = cliente.get(f"{API}/auth/perfil", headers={"Authorization": f"Bearer {_token(**cambio)}"})
    assert r.status_code == 401


def test_token_completo_sigue_funcionando(cliente):
    r = cliente.get(f"{API}/auth/perfil", headers={"Authorization": f"Bearer {_token()}"})
    assert r.status_code == 200

def test_no_se_cambia_el_tipo_con_reservaciones_vigentes(cliente, sesion, _bd_duenio):
    fila = _bd_duenio.execute("""
        SELECT h.id_habitacion, h.numero, h.piso,
               (SELECT t.id_tipo_habitacion FROM tipo_habitacion t
                 WHERE t.id_hotel = h.id_hotel AND t.id_tipo_habitacion <> h.id_tipo_habitacion LIMIT 1)
          FROM habitacion h
         WHERE EXISTS (SELECT 1 FROM reservacion_habitacion rh
                        WHERE rh.id_habitacion = h.id_habitacion AND rh.activa AND upper(rh.periodo) > current_date)
         LIMIT 1""").fetchone()
    if fila is None or fila[3] is None:
        pytest.skip("Los datos de prueba no tienen una habitación con reservaciones futuras")
    id_habitacion, numero, piso, otro_tipo = fila
    r = cliente.put(f"{API}/habitaciones/{id_habitacion}", headers=sesion(ADMIN),
                    json={"idTipoHabitacion": otro_tipo, "numero": numero, "piso": piso})
    assert r.status_code == 409
    assert r.json()["codigo"] == "habitacion_con_reservaciones"

def test_sincronizar_libera_bloqueos_viejos(bd_api, _bd_duenio):
    """Antes solo liberaba bloqueos que terminaron en los últimos 7 días. Aquí terminó hace 30."""
    id_habitacion, id_usuario = _bd_duenio.execute("""
        SELECT h.id_habitacion, (SELECT id_usuario FROM usuario ORDER BY id_usuario LIMIT 1)
          FROM habitacion h
         WHERE h.estado = 'disponible' AND h.activo
           AND NOT EXISTS (SELECT 1 FROM bloqueo_habitacion b WHERE b.id_habitacion = h.id_habitacion)
         ORDER BY h.id_habitacion DESC LIMIT 1""").fetchone()
    _bd_duenio.execute("""
        INSERT INTO bloqueo_habitacion (id_habitacion, periodo, motivo, creado_por)
        VALUES (%s, daterange(current_date - 40, current_date - 30), 'Prueba H-16', %s)""", (id_habitacion, id_usuario))
    _bd_duenio.execute("UPDATE habitacion SET estado = 'en_mantenimiento' WHERE id_habitacion = %s", (id_habitacion,))
    try:
        assert bd_api.execute("SELECT sp_mantenimiento_sincronizar_estados()").fetchone()[0] >= 1
        estado = _bd_duenio.execute("SELECT estado FROM habitacion WHERE id_habitacion = %s", (id_habitacion,)).fetchone()[0]
        assert estado == "disponible"
    finally:
        _bd_duenio.execute("UPDATE bloqueo_habitacion SET activo = false WHERE motivo = 'Prueba H-16'")
        _bd_duenio.execute("UPDATE habitacion SET estado = 'disponible' WHERE id_habitacion = %s", (id_habitacion,))


@pytest.mark.parametrize("sp, vacio", [
    ("SELECT sp_mantenimiento_sincronizar_estados()", (0,)),
    ("SELECT * FROM sp_seguridad_depurar_vencidos()", (0, 0, 0)),
])
def test_tarea_ocupada_por_otra_copia_no_se_repite(bd_api, sp, vacio):
    """Si otra copia de la API ya está ejecutando la tarea (tiene el candado), esta sale sin hacer nada."""
    candado = "tarea:sincronizar_mantenimiento" if "sincronizar" in sp else "tarea:depurar_vencidos"
    with psycopg.connect(obtener_configuracion().dsn) as otra_copia:
        otra_copia.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))", (candado,))
        assert bd_api.execute(sp).fetchone() == vacio