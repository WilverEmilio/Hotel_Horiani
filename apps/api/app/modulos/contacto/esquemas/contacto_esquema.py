from typing import Annotated, Literal

from pydantic import Field, StringConstraints

from ....shared.esquemas.comunes import ConsultaPaginada, Correo, EsquemaBase, Telefono

Asunto = Literal["reservacion", "informacion", "sugerencia", "otro"]
EstadoMensaje = Literal["nuevo", "leido", "respondido", "archivado"]

NombreContacto = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=100)]
TextoMensaje = Annotated[str, StringConstraints(strip_whitespace=True, min_length=10, max_length=2000)]


class MensajeContactoEsquema(EsquemaBase):
    id_hotel: int = Field(gt=0)
    nombre: NombreContacto
    correo: Correo
    telefono: Telefono | None = None
    asunto: Asunto
    mensaje: TextoMensaje
    token_turnstile: str | None = Field(None, max_length=2048, description="Respuesta del widget de Cloudflare Turnstile")
    sitio_web: str | None = Field(None, max_length=200, description="Campo trampa: debe llegar vacío")


class MensajesConsulta(ConsultaPaginada):
    id_hotel: int
    estado: EstadoMensaje | None = None


class EstadoMensajeEsquema(EsquemaBase):
    estado: Literal["leido", "respondido", "archivado"]