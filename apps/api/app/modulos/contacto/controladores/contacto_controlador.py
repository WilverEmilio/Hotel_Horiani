from typing import Annotated

from fastapi import Query, Request

from ....shared.middleware.autenticacion import ActorDep
from ....shared.utilidades.ip import obtener_ip
from ....shared.utilidades.respuesta import respuesta
from ..esquemas.contacto_esquema import (
    EstadoMensajeEsquema,
    MensajeContactoEsquema,
    MensajesConsulta,
)
from ..servicios import contacto_servicio as servicio


async def enviar_publico(datos: MensajeContactoEsquema, request: Request):
    await servicio.enviar(datos, obtener_ip(request))
    return respuesta("Mensaje enviado correctamente. Le responderemos pronto")


async def listar(q: Annotated[MensajesConsulta, Query()], actor: ActorDep):
    return respuesta("Mensajes obtenidos correctamente", await servicio.listar(actor.id_usuario, q))


async def cambiar_estado(id_mensaje: int, datos: EstadoMensajeEsquema, actor: ActorDep):
    return respuesta("Mensaje actualizado correctamente",
                     await servicio.cambiar_estado(actor.id_usuario, id_mensaje, datos.estado))