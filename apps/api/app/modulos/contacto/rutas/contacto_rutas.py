from fastapi import APIRouter

from ....shared.middleware.limite_peticiones import limite_por_ip
from ..controladores import contacto_controlador as c

rutas_contacto_publico = APIRouter(prefix="/publico/contacto", tags=["Público"])
rutas_contacto_publico.add_api_route(
    "", c.enviar_publico, methods=["POST"], status_code=201, summary="Enviar un mensaje desde la web",
    dependencies=[limite_por_ip("contacto", 5, 3600)])

rutas_contacto = APIRouter(prefix="/contacto", tags=["Contacto"])
rutas_contacto.add_api_route("/mensajes", c.listar, methods=["GET"], summary="Mensajes de contacto de un hotel")
rutas_contacto.add_api_route("/mensajes/{id_mensaje}/estado", c.cambiar_estado, methods=["PATCH"],
                             summary="Marcar un mensaje como leído, respondido o archivado")