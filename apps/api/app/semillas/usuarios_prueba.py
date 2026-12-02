"""Contraseña de los usuarios de prueba (solo con CARGAR_DATOS_PRUEBA=true y fuera de producción).

Se conecta con el usuario de aprovisionamiento (OPS_DB_USER / OPS_DB_PASSWORD), no con el de la API
(auditoría H-04). Se ejecuta de dos formas:
  - En desarrollo, sola al arrancar la API (main.py), si el .env tiene OPS_DB_USER.
  - A mano, por ejemplo para la base de la demo en Supabase, desde apps/api:
        uv run python -m app.semillas.usuarios_prueba
Solo toca usuarios activos que todavía no tienen contraseña: correrlo dos veces no cambia nada.
"""
import asyncio
import logging
import sys

from ..config.entorno import Configuracion, obtener_configuracion
from ..shared.utilidades.contrasena import hashear_contrasena
from .conexion_ops import FALTA_OPS, conexion_ops, establecer_contrasena_inicial

log = logging.getLogger("horiani.semillas")

CORREOS_PERSONAL = [
    "admin@horiani.test", "oficinista@horiani.test", "recepcion@horiani.test", "recepcion2@horiani.test",
    "limpieza@horiani.test", "lavanderia@horiani.test", "recepcion.sede2@horiani.test",
    "recepcion.sede3@horiani.test", "recepcion.sede4@horiani.test", "cliente@horiani.test",
]
CORREOS_CLIENTES = [f"cliente{n}@correo.test" for n in range(1, 81)]


async def contrasenas_de_prueba(conf: Configuracion) -> int:
    """Devuelve cuántos usuarios recibieron la contraseña."""
    if not (conf.es_desarrollo and conf.cargar_datos_prueba):
        return 0
    contrasena = conf.contrasena_datos_prueba.get_secret_value()
    if len(contrasena) < 8:
        log.warning("CONTRASENA_DATOS_PRUEBA vacía o menor a 8 caracteres: los usuarios de prueba quedan sin contraseña")
        return 0
    if conf.dsn_ops is None:
        log.warning("Sin OPS_DB_USER / OPS_DB_PASSWORD: los usuarios de prueba quedan sin contraseña")
        return 0
    definidas = 0
    async with conexion_ops(conf) as conexion:
        for correo in CORREOS_PERSONAL + CORREOS_CLIENTES:
            if await establecer_contrasena_inicial(conexion, correo, await hashear_contrasena(contrasena)):
                definidas += 1
    if definidas:
        log.info("Contraseña de prueba definida para %s usuarios", definidas)
    return definidas


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    conf = obtener_configuracion()
    if conf.dsn_ops is None:
        sys.exit(FALTA_OPS)
    if not (conf.es_desarrollo and conf.cargar_datos_prueba):
        sys.exit("Solo funciona con CARGAR_DATOS_PRUEBA=true y ENTORNO=desarrollo o pruebas")
    definidas = asyncio.run(contrasenas_de_prueba(conf))
    print(f"Listo: {definidas} usuarios de prueba recibieron la contraseña (los que ya tenían, no cambian)")


if __name__ == "__main__":
    main()
