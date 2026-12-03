import ipaddress

from fastapi import Request

from ...config.entorno import obtener_configuracion


def _es_ip(valor: str | None) -> bool:
    if not valor:
        return False
    try:
        ipaddress.ip_address(valor)
        return True
    except ValueError:
        return False


def obtener_ip(request: Request) -> str | None:
    conf = obtener_configuracion()
    if conf.encabezado_ip:
        valor = (request.headers.get(conf.encabezado_ip) or "").strip()
        if _es_ip(valor):
            return valor
    directa = request.client.host if request.client else None
    saltos = conf.proxies_confiables
    if saltos:
        cadena = [parte.strip() for encabezado in request.headers.getlist("x-forwarded-for")
                  for parte in encabezado.split(",") if parte.strip()]
        if len(cadena) >= saltos and _es_ip(cadena[-saltos]):
            return cadena[-saltos]
    return directa if _es_ip(directa) else None