import asyncio
import time
from collections import defaultdict, deque

from fastapi import Depends, Request

from ..errores.error_aplicacion import ErrorAplicacion

_MAXIMO_CLAVES = 10_000


class _Limitador:
    def __init__(self) -> None:
        self._usos: defaultdict[str, deque[float]] = defaultdict(deque)
        self._candado = asyncio.Lock()

    async def registrar(self, clave: str, maximo: int, segundos: int) -> int:
        """Registra un uso. Devuelve 0 si se permite, o los segundos que faltan para poder reintentar."""
        ahora = time.monotonic()
        async with self._candado:
            usos = self._usos[clave]
            while usos and usos[0] <= ahora - segundos:
                usos.popleft()
            if len(usos) >= maximo:
                return int(usos[0] + segundos - ahora) + 1
            usos.append(ahora)
            if len(self._usos) > _MAXIMO_CLAVES:
                self._limpiar(ahora)
            return 0

    def _limpiar(self, ahora: float) -> None:
        """Olvida las claves sin uso en la última hora, para que la memoria no crezca sin fin."""
        for clave in [c for c, usos in self._usos.items() if not usos or usos[-1] < ahora - 3600]:
            del self._usos[clave]

    def reiniciar(self) -> None:
        """Solo para pruebas automáticas."""
        self._usos.clear()


limitador = _Limitador()


async def verificar_limite(clave: str, maximo: int, segundos: int) -> None:
    espera = await limitador.registrar(clave, maximo, segundos)
    if espera:
        raise ErrorAplicacion("Demasiadas solicitudes. Intente de nuevo en unos momentos", "demasiadas_solicitudes",
                              429, encabezados={"Retry-After": str(espera)})


def limite_por_ip(nombre: str, maximo: int, segundos: int):
    """Dependencia para una ruta: máximo `maximo` peticiones por IP cada `segundos`."""
    async def _dependencia(request: Request) -> None:
        ip = request.client.host if request.client else "desconocida"
        await verificar_limite(f"{nombre}:{ip}", maximo, segundos)
    return Depends(_dependencia)