from fastapi import Request
from fastapi.responses import JSONResponse

from ...config.entorno import obtener_configuracion
from ..base_de_datos.ejecutar_procedimiento import ip_actual

TAMANO_MAXIMO = 1_048_576

async def contexto_peticion(request: Request, call_next):
    largo = request.headers.get("content-length", "")
    if largo.isdigit() and int(largo) > TAMANO_MAXIMO:
        return JSONResponse(status_code=413, content={"codigo": "solicitud_muy_grande",
                                                      "mensaje": "La solicitud es demasiado grande"})
    token = ip_actual.set(request.client.host if request.client else None)
    try:
        respuesta = await call_next(request)
    finally:
        ip_actual.reset(token)

    encabezados = respuesta.headers
    encabezados["X-Content-Type-Options"] = "nosniff"    
    encabezados["X-Frame-Options"] = "DENY"              
    encabezados["Referrer-Policy"] = "no-referrer"       
    if request.url.path.startswith("/api/v1/auth"):
        encabezados["Cache-Control"] = "no-store"         
    if obtener_configuracion().cookie_segura:            
        encabezados["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return respuesta