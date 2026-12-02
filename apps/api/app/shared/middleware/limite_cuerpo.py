from starlette.exceptions import HTTPException
from starlette.types import ASGIApp, Message, Receive, Scope, Send

TAMANO_MAXIMO = 1_048_576  # 1 MiB
MENSAJE = "La solicitud es demasiado grande"


class LimiteCuerpo:
    def __init__(self, app: ASGIApp, maximo: int = TAMANO_MAXIMO) -> None:
        self.app = app
        self.maximo = maximo

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        largo = dict(scope["headers"]).get(b"content-length", b"")
        if largo.isdigit() and int(largo) > self.maximo:
            await _responder_413(send)
            return

        recibido = 0

        async def receive_con_tope() -> Message:
            nonlocal recibido
            mensaje = await receive()
            if mensaje["type"] == "http.request":
                recibido += len(mensaje.get("body", b""))
                if recibido > self.maximo:
                    raise HTTPException(status_code=413, detail=MENSAJE)
            return mensaje

        await self.app(scope, receive_con_tope, send)


async def _responder_413(send: Send) -> None:
    cuerpo = b'{"codigo":"solicitud_muy_grande","mensaje":"La solicitud es demasiado grande"}'
    await send({"type": "http.response.start", "status": 413,
                "headers": [(b"content-type", b"application/json"), (b"content-length", str(len(cuerpo)).encode()),
                            (b"connection", b"close")]})
    await send({"type": "http.response.body", "body": cuerpo})