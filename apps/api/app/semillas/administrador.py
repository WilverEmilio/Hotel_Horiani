"""Crea el primer administrador en una base SIN datos de prueba (producción).

Uso, desde apps/api:
    uv run python -m app.semillas.administrador admin@correo-del-hotel.com

Se conecta con el usuario de aprovisionamiento (OPS_DB_USER / OPS_DB_PASSWORD del .env), no con el
de la API: la API no puede crear administradores (auditoría H-04).

La contraseña se pide en la consola (no se ve al escribir) y se guarda solo como hash Argon2id.
Si el administrador ya existe, no se modifica: el script solo muestra su id.
"""
import asyncio
import getpass
import sys

from pydantic import TypeAdapter, ValidationError

from ..config.entorno import obtener_configuracion
from ..shared.errores.error_aplicacion import ErrorAplicacion
from ..shared.esquemas.comunes import Correo
from ..shared.utilidades.contrasena import hashear_contrasena
from .conexion_ops import FALTA_OPS, conexion_ops, crear_administrador_semilla

MINIMO_CARACTERES = 12


def _pedir_contrasena() -> str:
    contrasena = getpass.getpass(f"Contraseña del administrador (mínimo {MINIMO_CARACTERES} caracteres): ")
    if len(contrasena) < MINIMO_CARACTERES:
        sys.exit(f"La contraseña debe tener al menos {MINIMO_CARACTERES} caracteres")
    if contrasena != getpass.getpass("Repita la contraseña: "):
        sys.exit("Las contraseñas no coinciden")
    return contrasena


async def crear_administrador(correo: str, contrasena: str) -> None:
    conf = obtener_configuracion()
    if conf.dsn_ops is None:
        sys.exit(FALTA_OPS)
    try:
        async with conexion_ops(conf) as conexion:
            id_usuario = await crear_administrador_semilla(conexion, correo, await hashear_contrasena(contrasena))
        print(f"Administrador listo: {correo} (id_usuario {id_usuario})")
    except ErrorAplicacion as e:
        sys.exit(f"No se pudo crear el administrador: {e.mensaje}")


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    try:
        correo = TypeAdapter(Correo).validate_python(sys.argv[1])
    except ValidationError:
        sys.exit("El correo no es válido")
    asyncio.run(crear_administrador(correo, _pedir_contrasena()))


if __name__ == "__main__":
    main()