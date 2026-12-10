import logging

from ....shared.errores.error_aplicacion import ErrorAplicacion
from ....shared.middleware.limite_peticiones import verificar_limite
from ....shared.utilidades.respuesta import paginar
from ....shared.utilidades.turnstile import verificar_turnstile
from ..esquemas.contacto_esquema import MensajeContactoEsquema, MensajesConsulta
from ..repositorios import contacto_repositorio as repositorio

log = logging.getLogger("horiani.contacto")

MAXIMO_POR_CORREO = 5
UN_DIA = 24 * 60 * 60


async def enviar(d: MensajeContactoEsquema, ip: str | None) -> None:
    if d.sitio_web:
        log.info("Mensaje de contacto descartado por el campo trampa")
        return

    if not await verificar_turnstile(d.token_turnstile, ip):
        raise ErrorAplicacion("No pudimos verificar que no es un robot. Recargue la página e intente de nuevo",
                              "verificacion_fallida", 400)

    await verificar_limite(f"contacto-correo:{d.correo.lower()}", MAXIMO_POR_CORREO, UN_DIA)
    await repositorio.crear_publico(d.id_hotel, d.nombre, d.correo, d.telefono, d.asunto, d.mensaje)


async def listar(id_actor: int, q: MensajesConsulta) -> dict:
    filas = await repositorio.listar(id_actor, q.id_hotel, q.estado, q.pagina, q.registros_por_pagina)
    return paginar(filas, q.pagina, q.registros_por_pagina)


async def cambiar_estado(id_actor: int, id_mensaje: int, estado: str) -> dict:
    await repositorio.cambiar_estado(id_actor, id_mensaje, estado)
    return {"id_mensaje_contacto": id_mensaje, "estado": estado}