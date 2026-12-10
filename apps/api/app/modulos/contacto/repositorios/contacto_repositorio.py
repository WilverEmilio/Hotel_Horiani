from ....shared.base_de_datos import ejecutar_procedimiento as ejecutar


async def crear_publico(id_hotel: int, nombre: str, correo: str, telefono: str | None,
                        asunto: str, mensaje: str) -> int:
    return await ejecutar.valor("sp_contacto_crear_publico", id_hotel, nombre, correo, telefono, asunto, mensaje)


async def listar(id_actor: int, id_hotel: int, estado: str | None, pagina: int, tamano: int) -> list[dict]:
    return await ejecutar.filas("sp_contacto_listar", id_actor, id_hotel, estado, pagina, tamano)


async def cambiar_estado(id_actor: int, id_mensaje: int, estado: str) -> None:
    await ejecutar.procedimiento("sp_contacto_cambiar_estado", id_actor, id_mensaje, estado)


async def depurar() -> int:
    return await ejecutar.valor("sp_contacto_depurar")