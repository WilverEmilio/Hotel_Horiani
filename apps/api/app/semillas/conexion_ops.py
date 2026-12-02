"""Llamadas a los stored procedures de aprovisionamiento (auditoría H-04).

sp_seguridad_crear_administrador_semilla y sp_seguridad_establecer_contrasena_inicial solo los puede
ejecutar el rol horiani_ops, no la API. Por eso no están en ningún repositorio de la API: los comandos
de semillas abren su propia conexión con OPS_DB_USER / OPS_DB_PASSWORD.
"""
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import psycopg

from ..config.entorno import Configuracion
from ..shared.errores.catalogo_errores import traducir_error_bd

FALTA_OPS = ("Faltan OPS_DB_USER y OPS_DB_PASSWORD en el .env. Son las credenciales del usuario de "
             "aprovisionamiento (rol horiani_ops), distinto al de la API.")


@asynccontextmanager
async def conexion_ops(conf: Configuracion) -> AsyncIterator[psycopg.AsyncConnection]:
    if conf.dsn_ops is None:
        raise RuntimeError(FALTA_OPS)
    async with await psycopg.AsyncConnection.connect(conf.dsn_ops, autocommit=True) as conexion:
        yield conexion


async def _valor(conexion: psycopg.AsyncConnection, consulta: str, *args):
    try:
        cur = await conexion.execute(consulta, args)
        return (await cur.fetchone())[0]
    except psycopg.Error as e:
        raise traducir_error_bd(e) from e


async def crear_administrador_semilla(conexion: psycopg.AsyncConnection, correo: str, contrasena_hash: str) -> int:
    return await _valor(conexion, "SELECT sp_seguridad_crear_administrador_semilla(%s, %s)", correo, contrasena_hash)


async def establecer_contrasena_inicial(conexion: psycopg.AsyncConnection, correo: str, contrasena_hash: str) -> bool:
    return bool(await _valor(conexion, "SELECT sp_seguridad_establecer_contrasena_inicial(%s, %s)",
                             correo, contrasena_hash))
