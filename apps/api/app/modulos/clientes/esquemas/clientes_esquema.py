from typing import Literal

from pydantic import Field
from uuid import UUID

from ....shared.esquemas.comunes import (
    ConsultaPaginada,
    Correo,
    Direccion,
    Documento,
    EsquemaBase,
    Nombre,
    Pais,
    Telefono,
)

TipoDocumento = Literal["dpi", "pasaporte"]


class RegistrarClienteEsquema(EsquemaBase):
    nombres: Nombre
    apellidos: Nombre
    telefono: Telefono
    tipo_documento: TipoDocumento
    numero_documento: Documento
    pais: Pais = "Guatemala"
    correo: Correo | None = Field(None, description="Si se envía, se crea su cuenta sin contraseña")


class ActualizarClienteEsquema(EsquemaBase):
    nombres: Nombre
    apellidos: Nombre
    telefono: Telefono
    tipo_documento: TipoDocumento
    numero_documento: Documento
    pais: Pais = "Guatemala"


class MiPerfilEsquema(EsquemaBase):
    nombres: Nombre
    apellidos: Nombre
    telefono: Telefono
    pais: Pais = "Guatemala"
    tipo_documento: TipoDocumento | None = None
    numero_documento: Documento | None = None


class MarketingEsquema(EsquemaBase):
    acepta: bool


class BajaMarketingEsquema(EsquemaBase):
    token: UUID


class EliminarCuentaEsquema(EsquemaBase):
    contrasena: str = Field(min_length=1, max_length=128, description="Contraseña actual, para confirmar")


class CuentaEsquema(EsquemaBase):
    correo: Correo


class ClientesConsulta(ConsultaPaginada):
    busqueda: str | None = Field(None, max_length=100, description="Nombre, documento, teléfono o correo")
    activo: bool | None = None
    ordenar_por: Literal["nombre", "creadoEn", "estancias", "totalPagado"] = "nombre"
    direccion: Direccion = "asc"