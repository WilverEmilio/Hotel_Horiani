from fastapi import APIRouter

from ....shared.middleware.limite_peticiones import limite_por_ip
from ..controladores import clientes_controlador as c

rutas_clientes = APIRouter(prefix="/clientes", tags=["Clientes"])
r = rutas_clientes
r.add_api_route("", c.registrar, methods=["POST"], status_code=201,
                summary="Registrar cliente en recepción (con o sin cuenta)")
r.add_api_route("", c.listar, methods=["GET"], summary="Listado con búsqueda y estadísticas")
r.add_api_route("/mi-perfil", c.actualizar_mi_perfil, methods=["PUT"],
                summary="El cliente edita sus datos (el documento solo lo puede agregar, no cambiar)")
r.add_api_route("/mis-datos", c.mis_datos, methods=["GET"],
                summary="Todo lo que el sistema guarda del cliente (para verlo o descargarlo)")
r.add_api_route("/mi-marketing", c.cambiar_marketing, methods=["PUT"],
                summary="Dar o retirar el permiso para recibir promociones")
r.add_api_route("/mi-cuenta/eliminar", c.eliminar_mi_cuenta, methods=["POST"],
                summary="Eliminar la cuenta: anonimiza los datos personales (pide la contraseña)")
r.add_api_route("/{id_cliente}", c.obtener, methods=["GET"], summary="Datos y estadísticas del cliente")
r.add_api_route("/{id_cliente}", c.actualizar, methods=["PUT"], summary="Editar cliente (personal)")
r.add_api_route("/{id_cliente}/cuenta", c.crear_cuenta, methods=["POST"], status_code=201,
                summary="Crear cuenta (sin contraseña) a un cliente que no tenía")
r.add_api_route("/{id_cliente}/activo", c.cambiar_activo, methods=["PATCH"], summary="Activar o desactivar cliente")

rutas_marketing_publico = APIRouter(prefix="/publico/marketing", tags=["Público"])
rutas_marketing_publico.add_api_route(
    "/baja", c.baja_marketing, methods=["POST"], summary="Darse de baja de las promociones (enlace del correo)",
    dependencies=[limite_por_ip("baja-marketing", 20, 3600)])