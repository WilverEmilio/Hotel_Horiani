from fastapi import Depends, Request

from ..base_de_datos import ejecutar_procedimiento as ejecutar
from ..errores.error_aplicacion import ErrorAplicacion
from ..utilidades.ip import obtener_ip


async def verificar_limite(clave: str, maximo: int, segundos: int) -> None:
    espera = await ejecutar.valor("sp_seguridad_registrar_peticion", clave[:300], maximo, segundos)
    if espera:
        raise ErrorAplicacion("Demasiadas solicitudes. Intente de nuevo en unos momentos", "demasiadas_solicitudes",
                              429, encabezados={"Retry-After": str(espera)})


def limite_por_ip(nombre: str, maximo: int, segundos: int):
    async def _dependencia(request: Request) -> None:
        await verificar_limite(f"{nombre}:{obtener_ip(request) or 'desconocida'}", maximo, segundos)
    return Depends(_dependencia)