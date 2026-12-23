from typing import Annotated

from fastapi import Query
from fastapi.responses import JSONResponse
from ...autenticacion.controladores.autenticacion_controlador import (
    borrar_cookie_sesion,
)
from ....shared.esquemas.comunes import CambiarEstadoEsquema
from ....shared.middleware.autenticacion import ActorDep
from ....shared.utilidades.respuesta import respuesta
from ..esquemas.clientes_esquema import (
    ActualizarClienteEsquema,
    ClientesConsulta,
    CuentaEsquema,
    MiPerfilEsquema,
    RegistrarClienteEsquema,
    BajaMarketingEsquema,
    EliminarCuentaEsquema,
    MarketingEsquema
)
from ..servicios import clientes_servicio as servicio


async def registrar(datos: RegistrarClienteEsquema, actor: ActorDep):
    return respuesta("Cliente registrado correctamente",
                     await servicio.registrar_en_recepcion(actor.id_usuario, datos))


async def listar(q: Annotated[ClientesConsulta, Query()], actor: ActorDep):
    return respuesta("Clientes obtenidos correctamente", await servicio.listar(actor.id_usuario, q))


async def actualizar_mi_perfil(datos: MiPerfilEsquema, actor: ActorDep):
    await servicio.actualizar_mi_perfil(actor.id_usuario, datos)
    return respuesta("Perfil actualizado correctamente")

async def mis_datos(actor: ActorDep):
    return respuesta("Sus datos", await servicio.mis_datos(actor.id_usuario))


async def cambiar_marketing(datos: MarketingEsquema, actor: ActorDep):
    resultado = await servicio.cambiar_marketing(actor.id_usuario, datos.acepta)
    mensaje = ("Listo, le enviaremos promociones por correo" if datos.acepta
               else "Listo, ya no le enviaremos promociones por correo")
    return respuesta(mensaje, resultado)


async def baja_marketing(datos: BajaMarketingEsquema):
    await servicio.baja_marketing(datos.token)
    return respuesta("Listo, ya no le enviaremos promociones por correo")


async def eliminar_mi_cuenta(datos: EliminarCuentaEsquema, actor: ActorDep):
    await servicio.eliminar_mi_cuenta(actor.id_usuario, datos.contrasena)
    resp = JSONResponse(status_code=200, content=respuesta("Su cuenta y sus datos personales fueron eliminados"))
    borrar_cookie_sesion(resp)
    return resp


async def obtener(id_cliente: int, actor: ActorDep):
    return respuesta("Cliente obtenido correctamente", await servicio.obtener(actor.id_usuario, id_cliente))


async def actualizar(id_cliente: int, datos: ActualizarClienteEsquema, actor: ActorDep):
    return respuesta("Cliente actualizado correctamente",
                     await servicio.actualizar(actor.id_usuario, id_cliente, datos))


async def crear_cuenta(id_cliente: int, datos: CuentaEsquema, actor: ActorDep):
    return respuesta("Cuenta creada correctamente. Genere un enlace para que el cliente defina su contraseña",
                     await servicio.crear_cuenta(actor.id_usuario, id_cliente, datos.correo))


async def cambiar_activo(id_cliente: int, datos: CambiarEstadoEsquema, actor: ActorDep):
    return respuesta("Cliente activado correctamente" if datos.activo else "Cliente desactivado correctamente",
                     await servicio.cambiar_activo(actor.id_usuario, id_cliente, datos.activo))