"""Verificación de Cloudflare Turnstile (la casilla "no soy un robot" del formulario de contacto).

https://developers.cloudflare.com/turnstile/get-started/server-side-validation/

- Sin TURNSTILE_SECRETO (solo en desarrollo y pruebas) no se verifica: así se puede probar sin
  cuenta de Cloudflare. En producción la configuración exige el secreto.
- Si Cloudflare no responde, se rechaza (falla cerrada): es preferible que alguien reintente a
  dejar pasar robots mientras Cloudflare está caído.
"""
import logging

import httpx

from ...config.entorno import obtener_configuracion

log = logging.getLogger("horiani.turnstile")
URL_VERIFICAR = "https://challenges.cloudflare.com/turnstile/v0/siteverify"


async def verificar_turnstile(token: str | None, ip: str | None) -> bool:
    secreto = obtener_configuracion().turnstile_secreto.get_secret_value()
    if not secreto:
        return True
    if not token:
        return False

    datos = {"secret": secreto, "response": token}
    if ip:
        datos["remoteip"] = ip
    try:
        async with httpx.AsyncClient(timeout=5) as cliente:
            r = await cliente.post(URL_VERIFICAR, data=datos)
            resultado = r.json()
    except (httpx.HTTPError, ValueError):
        log.warning("No se pudo verificar Turnstile con Cloudflare", exc_info=True)
        return False

    if not resultado.get("success"):
        log.info("Turnstile rechazó el token: %s", resultado.get("error-codes"))
        return False
    return True