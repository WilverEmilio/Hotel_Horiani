# API — Hotel Horiani

Backend del sistema Hotel Horiani, hecho en **Python 3.12 + FastAPI**. Lo usan la página web, el panel administrativo y la app móvil.

La API **no tiene lógica de datos propia ni ORM**: valida lo que llega, identifica al usuario y llama un **stored procedure** de PostgreSQL. Las reglas de negocio y los permisos se cumplen dentro de la base de datos (ver [`db/README.md`](../../db/README.md)).

| | |
|---|---|
| Dirección local | `http://localhost:8000` |
| Prefijo de las rutas | `/api/v1` |
| Documentación interactiva | <http://localhost:8000/docs> (solo fuera de producción) |
| Rutas | 132 en 15 módulos |
| Pruebas automáticas | 64, en `apps/api/tests` ([sección 16](#16-pruebas-automáticas)) |
| Instalación | [README raíz, sección 7](../../README.md#7-instalación-paso-a-paso) |

---

## Contenido

1. [Comandos](#1-comandos)
2. [Dependencias](#2-dependencias)
3. [Estructura de carpetas](#3-estructura-de-carpetas)
4. [Capas: cómo viaja una petición](#4-capas-cómo-viaja-una-petición)
5. [Código compartido (`shared/`)](#5-código-compartido-shared)
6. [Formato de peticiones y respuestas](#6-formato-de-peticiones-y-respuestas)
7. [Errores](#7-errores)
8. [Autenticación y sesiones](#8-autenticación-y-sesiones)
9. [Encabezados especiales](#9-encabezados-especiales)
10. [Rutas por módulo](#10-rutas-por-módulo)
11. [Pagos en línea](#11-pagos-en-línea)
12. [Tareas programadas](#12-tareas-programadas)
13. [Cómo agregar un módulo nuevo](#13-cómo-agregar-un-módulo-nuevo)
14. [Semillas: usuarios de prueba y administrador](#14-semillas-usuarios-de-prueba-y-administrador)
15. [Decisiones técnicas](#15-decisiones-técnicas)
16. [Pruebas automáticas](#16-pruebas-automáticas)
17. [Protección contra abuso](#17-protección-contra-abuso)
18. [Pendientes](#18-pendientes)

---

## 1. Comandos

Todos se ejecutan **desde `apps/api`**, con la base de datos encendida (`docker compose up -d` en la raíz).

| Para qué | Comando |
|---|---|
| Instalar o actualizar dependencias | `uv sync` |
| Arrancar en desarrollo (se reinicia sola al guardar un archivo) | `uv run fastapi dev app/main.py` |
| Arrancar sin recarga automática (producción) | `uv run fastapi run app/main.py` |
| Usar otro puerto | `uv run fastapi dev app/main.py --port 8001` |
| Revisar el código con Ruff | `uv run ruff check app tests` |
| Corregir automáticamente lo que Ruff pueda (por ejemplo, el orden de los imports) | `uv run ruff check app tests --fix` |
| Correr las pruebas automáticas | `uv run pytest` |
| Ver el nombre de cada prueba | `uv run pytest -v` |
| Correr un solo archivo de pruebas | `uv run pytest tests/test_permisos.py` |
| Parar en la primera prueba que falle | `uv run pytest -x` |
| Agregar una librería | `uv add nombre-libreria` (o `uv add --dev nombre` si solo es para desarrollo) |
| Crear el administrador de producción | `uv run python -m app.semillas.administrador correo@dominio.com` |
| Poner las contraseñas de prueba a mano | `uv run python -m app.semillas.usuarios_prueba` |

> `uv run` usa el entorno virtual `apps/api/.venv` sin tener que activarlo. No use `pip install`: uv lleva las versiones exactas en `uv.lock`.

---

## 2. Dependencias

Definidas en `pyproject.toml`. Las versiones exactas están en `uv.lock`, que se sube al repositorio y **no se edita a mano**.

| Librería | Para qué |
|---|---|
| `fastapi[standard]` | Framework web. Incluye Uvicorn (servidor), el comando `fastapi` y `python-multipart` (formularios) |
| `pydantic-settings` | Leer el `.env` y validar la configuración |
| `psycopg[binary,pool]` | Driver de PostgreSQL, asíncrono, con pool de conexiones |
| `argon2-cffi` | Hash de contraseñas con Argon2id |
| `pyjwt` | Firmar y verificar los access tokens (JWT) |
| `apscheduler` | Tareas programadas dentro de la API |
| `ruff` (desarrollo) | Revisión de estilo y errores |
| `pytest`, `pytest-asyncio`, `httpx` (desarrollo) | Pruebas automáticas ([sección 16](#16-pruebas-automáticas)) |

---

## 3. Estructura de carpetas

```
apps/api/
├── pyproject.toml              # dependencias y configuración de Ruff
├── uv.lock                     # versiones exactas
├── .python-version             # 3.12
├── tests/                      # pruebas automáticas (sección 16)
└── app/
    ├── main.py                 # punto de entrada: ciclo de vida (abrir base, semillas, tareas)
    ├── aplicacion.py           # arma FastAPI: CORS, manejo de errores, middleware, rutas, /health
    ├── config/
    │   ├── entorno.py          # lee y valida el .env (clase Configuracion)
    │   └── base_de_datos.py    # abre y cierra el pool de conexiones
    ├── shared/                 # código común a todos los módulos (sección 5)
    │   ├── base_de_datos/      #   ejecutar_procedimiento: la ÚNICA forma de llamar a la base
    │   ├── errores/            #   ErrorAplicacion y traducción de errores de PostgreSQL
    │   ├── esquemas/           #   tipos y esquemas base reutilizables (comunes.py)
    │   ├── middleware/         #   autenticación, IP y encabezados, límite de peticiones, manejo de errores
    │   └── utilidades/         #   camelCase, respuestas, contraseñas, tokens, encabezados
    ├── modulos/                # un módulo por área del negocio
    │   ├── autenticacion/
    │   ├── usuarios/
    │   ├── hoteles/
    │   ├── habitaciones/
    │   ├── reservaciones/
    │   ├── pagos/
    │   ├── clientes/
    │   ├── empleados/          #   empleados, turnos y asistencia
    │   ├── inventario/         #   inventario y lavandería
    │   ├── limpieza/
    │   ├── mantenimiento/
    │   ├── cupones/
    │   ├── contenido/          #   contenido editable de la página web
    │   ├── reportes/
    │   └── bitacora/
    ├── job/
    │   └── tareas_programadas.py
    └── semillas/
        ├── conexion_ops.py     # conexión con el usuario de aprovisionamiento (OPS_DB_USER)
        ├── usuarios_prueba.py  # contraseña de los usuarios de prueba (solo desarrollo)
        └── administrador.py    # crea el primer administrador (producción)
```

Cada módulo tiene la misma forma:

```
modulos/<modulo>/
├── rutas/          # qué URL y método llama a qué controlador
├── controladores/  # recibe la petición HTTP y arma la respuesta
├── servicios/      # lógica de la API (armar datos, pasarela, tokens...)
├── repositorios/   # una función por stored procedure
├── esquemas/       # qué datos se aceptan (Pydantic)
└── tipos/          # (opcional) clases internas que no son esquemas de entrada
```

> **Nombres de carpetas:** la mayoría de módulos usa `repositorios/` y `servicios/` en plural. Algunos usan el singular (`habitaciones/repositorio`, `inventario/repositorio`, `reservaciones/repositorio` y `reservaciones/servicio`). Funcionan igual. En módulos nuevos use el plural.

---

## 4. Capas: cómo viaja una petición

Ejemplo: un recepcionista hace check-out con `POST /api/v1/reservaciones/2753/checkout`.

```mermaid
sequenceDiagram
    participant C as Cliente (web / panel / móvil)
    participant M as Middleware
    participant R as Ruta
    participant Ct as Controlador
    participant S as Servicio
    participant Rp as Repositorio
    participant E as ejecutar_procedimiento
    participant B as PostgreSQL

    C->>M: POST /api/v1/reservaciones/2753/checkout<br/>Authorization: Bearer ...
    M->>M: guarda la IP de la petición
    M->>R: busca la ruta
    R->>Ct: checkout(id_reservacion=2753, actor)
    Note over Ct: ActorDep lee el token:<br/>id_usuario y rol
    Ct->>S: checkout(id_actor, 2753)
    S->>Rp: checkout(id_actor, 2753)
    Rp->>E: fila("sp_estancia_checkout", id_actor, 2753)
    E->>B: SET horiani.ip + SELECT * FROM sp_estancia_checkout(...)
    B-->>E: fila o error HH409
    E-->>Rp: dict (snake_case)
    Rp-->>S: dict
    S-->>Ct: dict
    Ct-->>C: {"mensaje": "...", "datos": {...camelCase}}
```

| Capa | Responsabilidad | No debe |
|---|---|---|
| **Rutas** | Unir URL + método + controlador, con código de estado y resumen para `/docs` | Tener lógica |
| **Controladores** | Recibir la petición (cuerpo, consulta, encabezados, usuario) y devolver `respuesta(mensaje, datos)` | Llamar a la base |
| **Servicios** | Lógica propia de la API: preparar datos, hash de contraseñas, tokens, pasarela, convertir el orden a snake_case, paginar | Saber de HTTP (`Request`, códigos de estado) |
| **Repositorios** | Una función por stored procedure, con los parámetros **en el orden exacto** del SP | Tener reglas de negocio |
| **Esquemas** | Validar la forma de los datos de entrada (tipos, largos, valores permitidos) | Validar reglas que dependen de datos guardados (eso lo hace la base) |

**Dónde va cada regla:**
- Forma del dato (un DPI tiene 13 dígitos, un porcentaje no pasa de 100, la fecha final no es anterior a la inicial) → **esquema**.
- Regla que depende de lo guardado (la habitación está libre, el saldo alcanza, el usuario tiene permiso en ese hotel) → **stored procedure**.

---

## 5. Código compartido (`shared/`)

| Archivo | Qué hace |
|---|---|
| `base_de_datos/ejecutar_procedimiento.py` | La **única** forma de llamar a la base. `filas()` (varias filas), `fila()` (una o `None`), `valor()` (un solo valor) y `procedimiento()` (sin resultado). Valida que el nombre sea `sp_…`, arma `SELECT * FROM "sp_x"(%s, %s…)` con parámetros (nunca concatena valores), abre una transacción por llamada, guarda la IP para la bitácora (`set_config('horiani.ip', …)`) y reintenta una vez si hay un interbloqueo. `ejecutar.json(valor)` manda un dict o una lista como JSONB |
| `errores/error_aplicacion.py` | `ErrorAplicacion(mensaje, codigo, estado_http, detalles, encabezados)`: el error que entienden los manejadores |
| `errores/catalogo_errores.py` | Traduce los errores de PostgreSQL a HTTP (sección 7) |
| `esquemas/comunes.py` | `EsquemaBase` (camelCase, rechaza campos desconocidos), `EsquemaConsulta` y `ConsultaPaginada` para query strings, y tipos reutilizables: `Correo`, `Texto`, `TextoCorto`, `TextoOpcional`, `Contrasena`, `Nombre`, `Telefono`, `Documento`, `Pais`, `Monto`, `MontoCero`, `Cantidad`, `CantidadCero`, `Porcentaje`, `Direccion`; y esquemas como `CambiarEstadoEsquema`, `OrdenIdsEsquema`, `MotivoEsquema`, `ObservacionEsquema` |
| `middleware/autenticacion.py` | `ActorDep`: lee el `Authorization: Bearer` y entrega `Actor(id_usuario, rol)`. Sin token o con token vencido → 401 `no_autenticado` |
| `middleware/contexto.py` | Guarda la IP de cada petición (para la bitácora) y agrega los encabezados de seguridad (sección 17) |
| `middleware/limite_cuerpo.py` | `LimiteCuerpo`: middleware ASGI que cuenta los bytes del cuerpo a medida que llegan y corta en 1 MiB con 413, venga o no con `Content-Length` (también *chunked*) |
| `middleware/limite_peticiones.py` | Límite de peticiones. El contador vive en PostgreSQL (`sp_seguridad_registrar_peticion`), así que vale igual con una o varias copias de la API. `limite_por_ip(nombre, maximo, segundos)` se pone como dependencia de una ruta; `verificar_limite(clave, …)` se llama desde un servicio (por ejemplo, por correo). Al pasarse: 429 con `Retry-After` |
| `middleware/manejo_errores.py` | Convierte cualquier error en `{codigo, mensaje, detalles}` |
| `utilidades/mapeo.py` | `a_camel()` y `a_snake()`: convierten las claves de los diccionarios |
| `utilidades/respuesta.py` | `respuesta(mensaje, datos, conservar)` y `paginar(filas, pagina, tamano)` |
| `utilidades/contrasena.py` | `hashear_contrasena()` y `verificar_contrasena()` con Argon2id, en un hilo aparte para no bloquear la API, y máximo 4 cálculos a la vez |
| `utilidades/tokens.py` | Crear y leer access tokens JWT, generar refresh tokens y su hash SHA-256 |
| `utilidades/ip.py` | `obtener_ip(request)`: la IP real del visitante. Primero mira `ENCABEZADO_IP` (en FastAPI Cloud, `cf-connecting-ip`, que pone Cloudflare y el visitante no puede falsificar). Si no está, con `PROXIES_CONFIABLES=N` la toma de `X-Forwarded-For` contando N desde el final; con `0` usa la conexión directa. Si no es una IP válida, la descarta. La usan el límite de peticiones, la bitácora y los refresh tokens |
| `utilidades/encabezado.py` | `ClienteDep` (`X-Cliente: web/movil`) y `LlaveDep` (`Idempotency-Key`) |

---

## 6. Formato de peticiones y respuestas

### Claves en camelCase

La base de datos usa `snake_case`; los clientes JavaScript usan `camelCase`. La API convierte en los dos sentidos:

| Dónde | Ejemplo |
|---|---|
| Lo que envía el cliente | `{"idHotel": 1, "fechaEntrada": "2027-03-10"}` |
| Lo que recibe Python | `d.id_hotel`, `d.fecha_entrada` |
| Lo que devuelve la base | `{"id_reservacion": 2753, "monto_anticipo": 42.5}` |
| Lo que recibe el cliente | `{"idReservacion": 2753, "montoAnticipo": 42.5}` |

Hay una excepción: el contenido libre que se guarda como JSONB **se devuelve tal cual**. Es el caso de `valor` en contenido web y de `valorAnterior` y `valorNuevo` en la bitácora. Se logra con el parámetro `conservar` de `respuesta()`.

### Respuesta correcta

```json
{
  "mensaje": "Reservación creada correctamente",
  "datos": { "idReservacion": 2753, "codigo": "HOR-2026-002753", "estado": "pendiente_pago" }
}
```

### Listados paginados

Consulta: `?pagina=1&registrosPorPagina=20&ordenarPor=creadoEn&direccion=desc` (máximo 100 por página).

```json
{
  "mensaje": "Reservaciones obtenidas correctamente",
  "datos": {
    "items": [ { "...": "..." } ],
    "pagina": 1,
    "tamanoPagina": 20,
    "totalRegistros": 642
  }
}
```

### Tipos de datos

| Tipo | Formato |
|---|---|
| Fecha | `"2027-03-10"` |
| Hora | `"22:00"` |
| Fecha y hora | ISO 8601 con zona: `"2026-11-24T19:01:34-06:00"` |
| Dinero | Número en quetzales con 2 decimales: `42.5` |
| Identificadores | Números enteros |

---

## 7. Errores

Todos los errores tienen la misma forma:

```json
{ "codigo": "saldo_pendiente", "mensaje": "La reservación tiene saldo pendiente de Q127.50" }
```

El `mensaje` está en español y se puede mostrar al usuario tal cual. El `codigo` es fijo y sirve para que el frontend decida qué hacer.

### Errores de validación (400)

Cuando los datos no tienen la forma correcta, la API responde **antes de llegar a la base**:

```json
{
  "codigo": "datos_invalidos",
  "mensaje": "Los datos enviados no son válidos",
  "detalles": [
    { "campo": "body.dpi", "mensaje": "Formato no válido" },
    { "campo": "query.idHotel", "mensaje": "Campo obligatorio" }
  ]
}
```

`campo` dice dónde está el error: `body.…` (cuerpo), `query.…` (URL) o `header.…` (encabezado). Para listas incluye la posición: `body.items.2.cantidad`.

### Errores de la base de datos

| Origen | HTTP | `codigo` |
|---|---|---|
| Stored procedure con SQLSTATE `HH401`, `HH403`, `HH404`, `HH409`, `HH422`, `HH423` | El número después de `HH` | El que manda el SP en `DETAIL` (por ejemplo `habitacion_no_disponible`, `sin_permiso`). Si parece el nombre de una restricción (`ck_`, `uq_`, `ex_`, `fk_`, `pk_`), sale `dato_invalido` |
| Restricción `CHECK` (23514) | 422 | `dato_invalido` (el nombre de la restricción solo queda en el log) |
| Operación prohibida por un trigger (23001), por ejemplo borrar un pago | 409 | `operacion_no_permitida`, con un mensaje genérico (el mensaje del trigger, que nombra tablas, solo queda en el log) |
| Duplicado (23505) | 409 | `registro_duplicado` |
| Fechas que se cruzan (23P01) | 409 | `conflicto_de_fechas` |
| Interbloqueo o serialización (40P01, 40001), después de reintentar una vez | 409 | `reintentar` |
| Valor con formato inválido (22P02, 22007, 22008, 22003, 22001) | 400 | `valor_invalido`, `fecha_invalida`, `valor_fuera_de_rango`, `texto_muy_largo` |
| Cualquier otro | 500 | `error_interno` (el detalle solo queda en el log del servidor) |

### Otros

| Situación | HTTP | `codigo` |
|---|---|---|
| Sin token o token vencido | 401 | `no_autenticado` |
| Refresh token inválido o reutilizado | 401 | `sesion_invalida` o `sesion_reutilizada` |
| Correo o contraseña incorrectos | 401 | `credenciales_invalidas` |
| Cuenta desactivada | 401 | `cuenta_inactiva` |
| Cuenta bloqueada por intentos fallidos (solo con la contraseña correcta) | 423 | `cuenta_bloqueada` |
| Registro con un correo que ya tiene cuenta de recepción | 409 | `registro_no_disponible` |
| Demasiadas peticiones | 429 | `demasiadas_solicitudes` (con encabezado `Retry-After`) |
| Cuerpo de más de 1 MiB (con o sin `Content-Length`) | 413 | `solicitud_muy_grande` |
| Anticipo en línea con `PASARELA=ninguna` | 409 | `pago_en_linea_no_disponible` |
| Ruta que no existe | 404 | `no_encontrado` |
| Método no permitido | 405 | `metodo_no_permitido` |

### Códigos de negocio agregados en la auditoría

| `codigo` | HTTP | Cuándo |
|---|---|---|
| `demasiadas_noches` | 422 | Reservación de más de 30 noches |
| `fecha_muy_lejana` | 422 | Entrada a más de 365 días de hoy |
| `demasiadas_pendientes` | 409 | El cliente ya tiene 2 reservaciones en línea sin pagar |
| `llave_reutilizada` | 409 | La misma `Idempotency-Key` se usó para otro pago (otra reservación, otro monto u otra persona) |
| `habitacion_con_reservaciones` | 409 | `PUT /habitaciones/{id}` cambia el tipo de una habitación con reservaciones vigentes (primero hay que reasignarlas) |

---

## 8. Autenticación y sesiones

### Tokens

| Token | Duración | Dónde viaja | Qué es |
|---|---|---|---|
| **Access token** | 15 minutos | Encabezado `Authorization: Bearer <token>` | JWT firmado (HS256) con `sub` (id_usuario), `rol`, `iss`, `aud` (`horiani`), `iat`, `exp` y `typ`. Todos son obligatorios: si falta uno, 401 |
| **Refresh token** | 7 días | Web: cookie `HttpOnly` con ruta `/api/v1/auth`. Móvil: en el cuerpo de la respuesta | Texto aleatorio. La base solo guarda su hash SHA-256 |

### Flujo

```mermaid
sequenceDiagram
    participant C as Cliente
    participant A as API
    C->>A: POST /auth/iniciar-sesion {correo, contrasena}
    A-->>C: accessToken (+ cookie o refreshToken)
    C->>A: GET /reservaciones (Authorization: Bearer accessToken)
    A-->>C: 200
    Note over C: 15 minutos después
    C->>A: GET /reservaciones
    A-->>C: 401 no_autenticado
    C->>A: POST /auth/renovar (cookie o {refreshToken})
    A-->>C: accessToken nuevo + refresh token nuevo
    C->>A: GET /reservaciones (token nuevo)
    A-->>C: 200
```

- **Rotación:** cada `renovar` invalida el refresh token usado y entrega uno nuevo.
- **Reutilización = robo:** si alguien usa un refresh token ya usado, la base **cierra todas las sesiones** de ese usuario. Por eso el frontend debe hacer **una sola renovación a la vez**.
- **Bloqueo:** 5 contraseñas incorrectas seguidas bloquean la cuenta 15 minutos. El 423 `cuenta_bloqueada` y el 401 `cuenta_inactiva` **solo se devuelven si la contraseña es correcta**.
- **Mismo mensaje** (401 `credenciales_invalidas`) para un correo que no existe, una contraseña incorrecta y una cuenta bloqueada con contraseña incorrecta, para no revelar qué correos están registrados. Además se calcula un hash falso, para que las respuestas tarden lo mismo.
- **Cambiar la contraseña** o **cambiar el rol** cierra todas las sesiones del usuario.

### Web y móvil

Se envía el encabezado `X-Cliente`:

| `X-Cliente` | Refresh token |
|---|---|
| `web` (o sin encabezado) | Se guarda en una cookie `HttpOnly` que JavaScript no puede leer. La web llama a `/auth/renovar` sin cuerpo |
| `movil` | Viene en `datos.refreshToken`. La app lo guarda (en SecureStore) y lo manda en el cuerpo: `{"refreshToken": "..."}` |

**Regla del canal:** el refresh token **sale por el mismo camino por el que llegó**.
- Al iniciar sesión se entrega en el cuerpo solo si llega `X-Cliente: movil` **y no hay encabezado `Origin`** (un navegador siempre manda `Origin`; la app nativa no). Si no, va en la cookie.
- Al renovar: si llegó en la cookie, el nuevo va en la cookie; si llegó en el cuerpo, el nuevo va en el cuerpo.

Así, un script inyectado en la web no puede pedir `X-Cliente: movil` para sacar el token de la cookie.

### Enlace para definir contraseña

Los clientes registrados en recepción y los empleados creados sin contraseña no pueden entrar. Mientras no haya servicio de correo:

1. El personal llama a `POST /usuarios/{idUsuario}/enlace-contrasena`. La respuesta trae una URL como `URL_WEB/definir-contrasena#token=…`, válida 24 horas y de **un solo uso**.
2. Se la comparte a la persona (WhatsApp, impreso…).
3. La web lee el token de `location.hash`, lo valida con `POST /auth/enlace-contrasena/validar` `{"token": "…"}` y lo usa con `POST /auth/enlace-contrasena`.

El token va después de `#` y en el **cuerpo** (nunca en la URL de la API): lo que va después de `#` no se envía al servidor, así que no queda en logs de proxies ni en el historial de nadie.

La base solo guarda el hash del token. Generar un enlace nuevo invalida el anterior.

---

## 9. Encabezados especiales

| Encabezado | Dónde | Para qué |
|---|---|---|
| `Authorization: Bearer <accessToken>` | Toda ruta con sesión | Identificar al usuario |
| `X-Cliente: web` o `movil` | `/auth/*` y `POST /reservaciones` | Cómo se entrega el refresh token, y origen de la reservación |
| `Idempotency-Key: <UUID>` | `POST /reservaciones`, `POST …/pagos/anticipo`, `POST …/pagos` y `POST /pagos/{id}/reembolsos` | Evitar duplicados por doble clic o reintentos |

**Cómo usar `Idempotency-Key`:** el frontend genera un UUID nuevo (`crypto.randomUUID()`) **por cada intento de operación** y lo reutiliza si repite la misma petición, por ejemplo después de un error de red. La segunda llamada no crea nada nuevo: devuelve el mismo resultado con `yaExistia: true`.

---

## 10. Rutas por módulo

La lista completa, con los campos de cada ruta y la opción de probarlas, está en <http://localhost:8000/docs>. Todas llevan el prefijo `/api/v1`, salvo `/health`. 🔓 = no necesita sesión.

### Sistema y público

| Método | Ruta | Qué hace |
|---|---|---|
| GET | `/health` 🔓 | Estado de la API y de la conexión a la base |
| GET | `/publico/hoteles` 🔓 | Hoteles activos |
| GET | `/publico/hoteles/{slug}` 🔓 | Hotel por slug, con carrusel y galería |
| GET | `/publico/servicios` 🔓 | Catálogo de servicios |
| GET | `/publico/hoteles/{idHotel}/tipos-habitacion` 🔓 | Tipos de habitación con precio, servicios e imágenes |
| GET | `/publico/hoteles/{idHotel}/disponibilidad` 🔓 | Disponibilidad y precio por tipo para unas fechas |
| GET | `/publico/hoteles/{idHotel}/tipos-habitacion/{idTipo}/habitaciones-libres` 🔓 | Números de habitación libres de un tipo |
| GET | `/publico/hoteles/{slug}/contenido/{pagina}` 🔓 | Contenido publicado de una página |
| POST | `/publico/contacto` 🔓 | Mensaje del formulario de contacto (Turnstile, campo trampa y límites) |

### Autenticación y usuarios

| Método | Ruta | Qué hace |
|---|---|---|
| POST | `/auth/registro` 🔓 | Crear cuenta de cliente e iniciar sesión |
| POST | `/auth/iniciar-sesion` 🔓 | Iniciar sesión (personal y clientes) |
| GET | `/auth/perfil` | Datos, hoteles y permisos del usuario |
| POST | `/auth/renovar` 🔓 | Renovar el access token (con el refresh token) |
| POST | `/auth/cerrar-sesion` 🔓 | Cerrar la sesión de este dispositivo |
| POST | `/auth/cerrar-todas` | Cerrar todas las sesiones del usuario |
| PUT | `/auth/contrasena` | Cambiar la contraseña |
| POST | `/auth/enlace-contrasena/validar` 🔓 | Validar un enlace para definir contraseña (token en el cuerpo) |
| POST | `/auth/enlace-contrasena` 🔓 | Definir la contraseña con el enlace |
| GET | `/roles` | Roles con sus permisos |
| PATCH | `/usuarios/{id}/estado` | Activar o desactivar un usuario |
| POST | `/usuarios/{id}/enlace-contrasena` | Generar el enlace para definir contraseña |

### Hoteles y habitaciones

| Método | Ruta | Qué hace |
|---|---|---|
| POST | `/hoteles` | Crear hotel |
| PUT | `/hoteles/{id}` | Editar o desactivar un hotel |
| GET / PUT | `/hoteles/{id}/configuracion` | Ver o modificar los parámetros del hotel |
| POST | `/hoteles/{id}/imagenes` | Agregar imagen al carrusel o galería |
| DELETE | `/hoteles/imagenes/{id}` | Quitar imagen |
| PUT | `/hoteles/{id}/imagenes/orden` | Reordenar imágenes |
| POST | `/servicios` | Agregar servicio al catálogo |
| POST | `/tipos-habitacion` | Crear tipo de habitación |
| PUT | `/tipos-habitacion/{id}` | Editar tipo |
| PUT | `/tipos-habitacion/{id}/precio` | Cambiar precio base (no afecta reservaciones existentes) |
| PUT | `/tipos-habitacion/{id}/servicios` | Definir los servicios del tipo |
| GET / POST | `/tipos-habitacion/{id}/tarifas` | Tarifas especiales por fechas |
| DELETE | `/tarifas/{id}` | Desactivar tarifa especial |
| POST | `/tipos-habitacion/{id}/imagenes` | Agregar imagen al tipo |
| DELETE | `/tipos-habitacion/imagenes/{id}` | Quitar imagen del tipo |
| PUT | `/tipos-habitacion/{id}/imagenes/orden` | Reordenar imágenes del tipo |
| GET / POST | `/habitaciones` | Listar o crear habitaciones |
| PUT | `/habitaciones/{id}` | Editar habitación |
| PATCH | `/habitaciones/{id}/estado` | Cambiar estado operativo |
| PATCH | `/habitaciones/{id}/activo` | Activar o desactivar |

### Reservaciones y pagos

| Método | Ruta | Qué hace |
|---|---|---|
| POST | `/reservaciones` | Crear reservación (queda pendiente de pago). Requiere `Idempotency-Key` |
| GET | `/reservaciones` | Listado del panel con filtros |
| GET | `/reservaciones/mias` | Historial del cliente en los 4 hoteles |
| GET | `/reservaciones/{id}` | Detalle con habitaciones, noches e historial |
| POST | `/reservaciones/{id}/cancelar` | Cancelar |
| PUT | `/reservaciones/habitaciones/{id}` | Reasignar a otra habitación del mismo tipo |
| POST | `/reservaciones/{id}/checkin` | Check-in |
| POST | `/reservaciones/{id}/checkout` | Check-out (saldo en cero; crea la tarea de limpieza) |
| POST | `/reservaciones/{id}/no-presentado` | Marcar no presentado |
| POST | `/reservaciones/{id}/pagos/anticipo` | Iniciar el pago en línea (devuelve la URL de la pasarela) |
| POST | `/pagos/avisos/{pasarela}` 🔓 | Aviso firmado de la pasarela (webhook) |
| POST | `/reservaciones/{id}/pagos` | Cobro en recepción (efectivo o tarjeta) |
| GET | `/reservaciones/{id}/pagos` | Pagos de una reservación con total, pagado y saldo |
| POST | `/pagos/{id}/reembolsos` | Registrar un reembolso |
| GET | `/pagos` | Listado de pagos del hotel |
| GET / POST | `/pasarela-simulada/pagar` 🔓 | Página de pago de prueba (no existe en producción) |

### Clientes y personal

| Método | Ruta | Qué hace |
|---|---|---|
| POST / GET | `/clientes` | Registrar cliente en recepción, o listarlos |
| PUT | `/clientes/mi-perfil` | El cliente edita sus datos |
| GET / PUT | `/clientes/{id}` | Ver o editar un cliente |
| POST | `/clientes/{id}/cuenta` | Crear cuenta a un cliente que no tenía |
| PATCH | `/clientes/{id}/activo` | Activar o desactivar |
| POST / GET | `/empleados` | Crear empleado (con o sin usuario), o listarlos |
| GET / PUT | `/empleados/{id}` | Ver o editar un empleado |
| PUT | `/empleados/{id}/hoteles` | Definir sus hoteles |
| POST | `/empleados/{id}/usuario` | Darle acceso al sistema |
| PATCH | `/empleados/{id}/rol` | Cambiar rol (cierra sus sesiones) |
| POST | `/empleados/{id}/baja` | Dar de baja |
| GET / POST | `/turnos` | Turnos del hotel |
| PUT | `/turnos/{id}` | Editar o desactivar turno |
| POST | `/empleados/{id}/turnos` | Asignar turno desde una fecha |
| POST | `/empleados/turnos/{id}/finalizar` | Terminar una asignación |
| POST / GET | `/asistencia` | Registrar o corregir un día, o listar registros |
| POST | `/asistencia/rango` | Vacaciones, permiso, descanso o suspensión de varios días |
| GET | `/asistencia/hoja-del-dia` | Empleados con turno ese día y lo registrado |
| GET | `/asistencia/resumen` | Conteo por estado de cada empleado |

### Operación

| Método | Ruta | Qué hace |
|---|---|---|
| GET / POST | `/inventario/categorias` | Categorías de artículos |
| POST | `/inventario/articulos` | Crear artículo |
| PUT | `/inventario/articulos/{id}` | Editar artículo |
| POST | `/inventario/articulos/{id}/entradas` | Compra o recepción a bodega |
| POST | `/inventario/articulos/{id}/conteos` | Conteo físico (registra el ajuste) |
| POST | `/inventario/articulos/{id}/consumos` | Salida de un insumo |
| POST | `/inventario/articulos/{id}/bajas` | Baja por daño o pérdida |
| POST | `/habitaciones/{id}/blancos` | Colocar blancos limpios en una habitación |
| GET | `/inventario/existencias` | Existencias por ubicación |
| GET | `/inventario/movimientos` | Kardex |
| GET | `/inventario/alertas` | Artículos bajo el mínimo |
| POST / GET | `/lavanderia/lotes` | Recibir blancos sucios, o listar lotes |
| GET | `/lavanderia/lotes/{id}` | Detalle de un lote |
| POST | `/lavanderia/lotes/{id}/devolver` | Devolver el lote a bodega (registra faltantes) |
| POST / GET | `/limpieza/tareas` | Crear tarea manual, o listar |
| PATCH | `/limpieza/tareas/{id}/asignar` | Asignar a un empleado |
| POST | `/limpieza/tareas/{id}/tomar` | Tomar la tarea |
| POST | `/limpieza/tareas/{id}/completar` | Completarla (la habitación queda disponible) |
| POST / GET | `/mantenimiento/reportes` | Reportar un daño, o listar reportes |
| PATCH | `/mantenimiento/reportes/{id}/estado` | Avanzar el reporte (resolver libera sus bloqueos) |
| POST / GET | `/mantenimiento/bloqueos` | Bloquear una habitación por fechas, o listar |
| DELETE | `/mantenimiento/bloqueos/{id}` | Liberar bloqueo |

### Cupones, contenido, reportes y bitácora

| Método | Ruta | Qué hace |
|---|---|---|
| POST / GET | `/cupones` | Crear cupón, o listar con su estado |
| POST | `/cupones/vista-previa` | Calcular el descuento sin gastar el cupón |
| GET / PUT | `/cupones/{id}` | Ver (con últimos usos) o editar |
| GET | `/contenido` | Todo el contenido, para el editor |
| PUT | `/contenido` | Crear o reemplazar un bloque |
| PATCH | `/contenido/{id}/publicado` | Publicar o despublicar |
| GET | `/reportes/dashboard` | Tarjetas del día (un hotel) |
| GET | `/reportes/ingresos` | Ingresos por día, semana o mes |
| GET | `/reportes/ocupacion` | Ocupación por tipo, con fila TOTAL |
| GET | `/reportes/ocupacion-diaria` | Ocupación día por día (máximo un año) |
| GET | `/reportes/clientes-frecuentes` | Ranking de clientes |
| GET | `/reportes/cancelaciones` | Canceladas, no presentadas y vencidas |
| GET | `/reportes/cancelaciones/resumen` | Conteo, valor y anticipación por tipo |
| GET | `/reportes/cupones` | Usos y descuento por cupón |
| GET | `/reportes/inventario` | Compras, consumo, faltantes y bajas |
| GET | `/bitacora` | Bitácora con filtros |
| GET | `/bitacora/catalogo` | Módulos y entidades (para filtros) |
| GET | `/bitacora/{entidad}/{idRegistro}` | Historial de un registro |
| GET | `/contacto/mensajes` | Mensajes de contacto de un hotel |
| PATCH | `/contacto/mensajes/{id}/estado` | Marcar leído, respondido o archivado |

**Quién puede usar cada ruta** lo decide el stored procedure según los permisos del rol. La matriz de permisos está en [`db/README.md`, sección 9](../../db/README.md#9-roles-y-permisos). En los reportes, no enviar `idHotel` da el consolidado de los 4 hoteles, y eso solo lo puede pedir el administrador.

---

## 11. Pagos en línea

```mermaid
sequenceDiagram
    participant W as Web / app
    participant A as API
    participant P as Pasarela
    participant B as Base de datos
    W->>A: POST /reservaciones/{id}/pagos/anticipo (Idempotency-Key)
    A->>B: sp_pagos_iniciar_anticipo → pago "pendiente"
    A-->>W: urlPago
    W->>P: El cliente abre urlPago y paga
    P->>A: POST /pagos/avisos/simulada (firma HMAC en x-firma)
    A->>A: Verifica la firma con la clave secreta
    A->>B: sp_pagos_confirmar_pasarela → pago "aprobado", reservación "confirmada"
    P-->>W: Redirige a URL_WEB/mis-reservaciones/{id}?pago=aprobado
    W->>A: GET /reservaciones/{id} (estado real)
```

- **Solo el aviso firmado confirma un pago.** El navegador no puede confirmar nada: el parámetro `?pago=aprobado` de la URL es solo informativo, y la web debe consultar el estado real.
- El aviso se lee como **bytes crudos**, porque la firma se calcula sobre el texto exacto que mandó la pasarela.
- Un aviso repetido devuelve `duplicado`, y uno que llega cuando la reservación ya expiró queda `anulado` (para reembolsarlo).
- **Pasarela simulada:** `GET /pasarela-simulada/pagar` muestra una página con los botones *Aprobar* y *Rechazar*, y envía el aviso firmado por el mismo camino que una pasarela real. Solo se registra fuera de producción.

### Modos de `PASARELA`

| Valor | Para qué | Qué pasa con el anticipo en línea |
|---|---|---|
| `simulada` | Desarrollo y pruebas. **No arranca en producción** | Se paga en la página de prueba |
| `ninguna` | Producción mientras no haya BAC o VisaNet | `POST …/pagos/anticipo` responde 409 `pago_en_linea_no_disponible`. La reservación en línea queda pendiente y el anticipo se cobra en el hotel con `POST …/pagos` |

Fuera de desarrollo, `PASARELA_SECRETO_WEBHOOK` es obligatorio (salvo con `ninguna`): sin él, nadie podría verificar la firma de los avisos.

### Agregar BAC o VisaNet

El contrato está en `modulos/pagos/tipos/pasarela_tipo.py` (`Pasarela`, con `crear_cobro()` y `verificar_aviso()`):

1. Crear `modulos/pagos/servicios/pasarela_bac_servicio.py` (o la que se elija) con una clase que cumpla ese contrato.
2. Registrarla en el diccionario `_PASARELAS` de `pasarela_simulada_servicio.py`.
3. Agregar su nombre al `Literal` de `pasarela` en `config/entorno.py`, y sus credenciales como variables nuevas.
4. Configurar en el banco la URL del aviso: `https://<dominio-api>/api/v1/pagos/avisos/bac`.

No hay que cambiar rutas, controladores ni la base de datos.

---

## 12. Tareas programadas

Están en `app/job/tareas_programadas.py`, con APScheduler. Se inician en el ciclo de vida de `main.py` después de abrir la conexión a la base, y se detienen antes de cerrarla.

| Tarea | Cuándo | Stored procedure | Qué hace |
|---|---|---|---|
| `expirar_reservaciones` | Cada minuto | `sp_reservaciones_expirar_pendientes` | Pasa a `expirada` las reservaciones sin anticipo cuyo plazo venció, y libera sus habitaciones |
| `sincronizar_mantenimiento` | Todos los días a las 00:05 (Guatemala) | `sp_mantenimiento_sincronizar_estados` | Pone en `en_mantenimiento` las habitaciones cuyo bloqueo empieza ese día, y devuelve a `disponible` las que terminaron su bloqueo |
| `depurar_sesiones` | Todos los días a las 03:00 (Guatemala) | `sp_seguridad_depurar_vencidos` | Borra refresh tokens y enlaces de contraseña vencidos, revocados o usados hace más de 30 días |
| `depurar_contacto` | Todos los días a las 03:15 (Guatemala) | `sp_contacto_depurar` | Borra los mensajes de contacto de más de 6 meses |

- Si una tarea falla, se escribe el error en el log y el reloj sigue funcionando.
- `coalesce=True` y `max_instances=1`: nunca corren dos a la vez ni se acumulan ejecuciones atrasadas.
- **Varias copias de la API:** cada stored procedure de las tareas de las 00:05 y las 03:00 toma un candado (`pg_try_advisory_xact_lock`). La copia que llega primero la ejecuta; las demás ven el candado ocupado y salen sin hacer nada. `expirar_reservaciones` ya usa `SKIP LOCKED`, así que tampoco se pisa.
- `TAREAS_ACTIVAS=false` las desactiva en esa copia.
- `sincronizar_mantenimiento` libera cualquier habitación cuyo bloqueo ya terminó, sin importar cuánto tiempo estuvo apagado el servidor.
- La disponibilidad **no depende** de estas tareas: la base ya ignora las reservaciones vencidas y evalúa los bloqueos por fecha. Las tareas solo mantienen al día los estados que ve el panel.

---

## 13. Cómo agregar un módulo nuevo

Ejemplo: un módulo `proveedores` que usa los stored procedures `sp_proveedores_crear` y `sp_proveedores_listar` (que primero se crean en un script nuevo de `db/scripts`; ver [`db/README.md`, sección 16](../../db/README.md#16-cómo-agregar-o-cambiar-un-script)).

**1. Crear las carpetas** (desde `apps/api`, en PowerShell):
```powershell
ni app\modulos\proveedores\__init__.py -Force
"rutas","controladores","servicios","repositorios","esquemas" | % { mkdir "app\modulos\proveedores\$_" -Force; ni "app\modulos\proveedores\$_\__init__.py" -Force }
```
En macOS / Linux:
```bash
mkdir -p app/modulos/proveedores/{rutas,controladores,servicios,repositorios,esquemas}
touch app/modulos/proveedores/__init__.py app/modulos/proveedores/{rutas,controladores,servicios,repositorios,esquemas}/__init__.py
```

**2. Esquemas** — `esquemas/proveedores_esquema.py`:
```python
from pydantic import Field

from ....shared.esquemas.comunes import ConsultaPaginada, EsquemaBase, Texto


class CrearProveedorEsquema(EsquemaBase):
    id_hotel: int
    nombre: Texto
    telefono: str | None = Field(None, max_length=20)


class ProveedoresConsulta(ConsultaPaginada):
    id_hotel: int
    busqueda: str | None = Field(None, max_length=100)
```

**3. Repositorio** — `repositorios/proveedores_repositorio.py`. Una función por SP, con los parámetros **en el mismo orden** que la firma del SP:
```python
"""Stored procedures de proveedores (script 035)."""
from ....shared.base_de_datos import ejecutar_procedimiento as ejecutar


async def crear(id_actor: int, id_hotel: int, nombre: str, telefono: str | None) -> int:
    return await ejecutar.valor("sp_proveedores_crear", id_actor, id_hotel, nombre, telefono)


async def listar(id_actor: int, id_hotel: int, busqueda: str | None, pagina: int, tamano: int) -> list[dict]:
    return await ejecutar.filas("sp_proveedores_listar", id_actor, id_hotel, busqueda, pagina, tamano)
```

**4. Servicio** — `servicios/proveedores_servicio.py`:
```python
from ....shared.utilidades.respuesta import paginar
from ..esquemas.proveedores_esquema import CrearProveedorEsquema, ProveedoresConsulta
from ..repositorios import proveedores_repositorio as repositorio


async def crear(id_actor: int, d: CrearProveedorEsquema) -> dict:
    return {"id_proveedor": await repositorio.crear(id_actor, d.id_hotel, d.nombre, d.telefono)}


async def listar(id_actor: int, q: ProveedoresConsulta) -> dict:
    filas = await repositorio.listar(id_actor, q.id_hotel, q.busqueda, q.pagina, q.registros_por_pagina)
    return paginar(filas, q.pagina, q.registros_por_pagina)
```

**5. Controlador** — `controladores/proveedores_controlador.py`:
```python
from typing import Annotated

from fastapi import Query

from ....shared.middleware.autenticacion import ActorDep
from ....shared.utilidades.respuesta import respuesta
from ..esquemas.proveedores_esquema import CrearProveedorEsquema, ProveedoresConsulta
from ..servicios import proveedores_servicio as servicio


async def crear(datos: CrearProveedorEsquema, actor: ActorDep):
    return respuesta("Proveedor creado correctamente", await servicio.crear(actor.id_usuario, datos))


async def listar(q: Annotated[ProveedoresConsulta, Query()], actor: ActorDep):
    return respuesta("Proveedores obtenidos correctamente", await servicio.listar(actor.id_usuario, q))
```

**6. Rutas** — `rutas/proveedores_rutas.py`:
```python
from fastapi import APIRouter

from ..controladores import proveedores_controlador as c

rutas_proveedores = APIRouter(prefix="/proveedores", tags=["Proveedores"])
rutas_proveedores.add_api_route("", c.crear, methods=["POST"], status_code=201, summary="Crear proveedor")
rutas_proveedores.add_api_route("", c.listar, methods=["GET"], summary="Listado de proveedores")
```

**7. Registrar** en `app/aplicacion.py`: importar `rutas_proveedores` y agregarlo a la lista `RUTAS`.

**8. Comprobar:** `uv run ruff check app --fix`, arrancar la API y probar en `/docs`.

### Reglas para no equivocarse

- **Rutas fijas antes que rutas con parámetros:** `/clientes/mi-perfil` va antes que `/clientes/{id_cliente}`, porque FastAPI usa la primera que coincide.
- **Qué función de `ejecutar` usar:** `filas` para listados, `fila` para una fila (o `None`), `valor` cuando el SP devuelve un número o un booleano, `procedimiento` cuando devuelve `void`.
- **Listas u objetos hacia la base:** `ejecutar.json(...)`. Si vienen de esquemas Pydantic, primero `[i.model_dump(mode="json") for i in items]`.
- **`ordenarPor`** llega en camelCase: conviértalo con `a_snake()` antes de mandarlo al SP.
- **Contraseñas:** siempre `await hashear_contrasena(...)` en el servicio. La base nunca recibe la contraseña en texto.
- **No valide permisos en la API:** el SP ya lo hace con `p_id_usuario_actor` y devuelve 403 o 404.
- **Nombres de archivo:** `<modulo>_rutas.py`, `<modulo>_controlador.py`, `<modulo>_servicio.py`, `<modulo>_repositorio.py`, `<modulo>_esquema.py`. Si el nombre del archivo no coincide con el import, la API no arranca (`ImportError`).

---

## 14. Semillas: usuarios de prueba y administrador

| Archivo | Cuándo corre | Qué hace |
|---|---|---|
Las semillas **no usan el usuario de la API**: se conectan con `OPS_DB_USER` / `OPS_DB_PASSWORD` (rol `horiani_ops`), el único que puede ejecutar los 2 stored procedures de aprovisionamiento (auditoría H-04). Si alguien obtuviera las credenciales de la API, no podría crear administradores ni poner contraseñas. Por eso `OPS_DB_*` **nunca** va en el servidor de la API; si aparece fuera de desarrollo, la API lo avisa en el log al arrancar.

| Archivo | Cuándo corre | Qué hace |
|---|---|---|
| `semillas/conexion_ops.py` | — | Abre la conexión con el usuario de aprovisionamiento y llama a `sp_seguridad_crear_administrador_semilla` y `sp_seguridad_establecer_contrasena_inicial` |
| `semillas/usuarios_prueba.py` | Al arrancar la API **solo** si `ENTORNO` es `desarrollo` o `pruebas`, `CARGAR_DATOS_PRUEBA=true` y hay `OPS_DB_USER`; o a mano | Pone la contraseña `CONTRASENA_DATOS_PRUEBA` a los 90 usuarios de prueba que no tienen contraseña. Nunca reemplaza una existente |
| `semillas/administrador.py` | A mano, una vez, en producción | Crea el primer administrador |

```
uv run python -m app.semillas.usuarios_prueba                            # p. ej. para una base en la nube
uv run python -m app.semillas.administrador admin@dominio-del-hotel.com
```

Para usarlos contra una base en la nube (Supabase, por ejemplo), corra el comando **desde su computadora** con un `.env` cuyos `DB_HOST`, `POSTGRES_PORT`, `POSTGRES_DB` y `OPS_DB_*` apunten a esa base.

- Pide la contraseña dos veces **sin mostrarla en pantalla** (mínimo 12 caracteres).
- Si el administrador ya existe, no cambia nada y solo muestra su id.
- Si el correo pertenece a un usuario con otro rol, muestra el error y termina.

---

## 15. Decisiones técnicas

| Decisión | Por qué |
|---|---|
| **FastAPI** | Validación automática con Pydantic, documentación `/docs` generada sola, soporte asíncrono |
| **Sin ORM, solo stored procedures** | Lo exige el enunciado. Toda la lógica de datos y los permisos viven en la base |
| **psycopg 3 asíncrono con pool** | Driver oficial y moderno de PostgreSQL, sin bloquear la API mientras espera a la base |
| **Estructura por capas y módulos** (como `shopcart/apps/api`) | Cada módulo en su carpeta: se sabe dónde está cada cosa y se pueden agregar módulos sin tocar los demás |
| **Pydantic para validar** (equivalente a Zod) | Los errores salen antes de llegar a la base, con el campo exacto y en español |
| **camelCase hacia afuera, snake_case adentro** | Cada lado usa la convención de su lenguaje |
| **Argon2id en un hilo aparte** | Es el algoritmo recomendado para contraseñas. Es lento a propósito, así que se calcula fuera del hilo principal para no frenar a los demás usuarios |
| **Refresh token en cookie HttpOnly (web) o en el cuerpo (móvil)** | En la web, JavaScript no puede leer la cookie (protege contra XSS). La app móvil no tiene cookies y lo guarda en SecureStore. Sale por el mismo canal por el que llegó |
| **Límite de peticiones en PostgreSQL** | En la nube puede haber varias copias de la API, y un contador en memoria valdría por copia y se reiniciaría en cada despliegue. Con una tabla `UNLOGGED` y un SP no hace falta Redis. Solo agrega una consulta en las rutas que tienen límite |
| **Usuario de aprovisionamiento aparte** | La API nunca puede crear administradores ni poner contraseñas, aunque se filtren sus credenciales |
| **Rutas en español con `/api/v1`** | Mismo idioma que el dominio. El `v1` permite cambiar la API en el futuro sin romper la app móvil instalada |
| **Pasarela detrás de un contrato (`Protocol`)** | Mientras el cliente decide entre BAC y VisaNet se trabaja con la simulada. Cambiarla no toca rutas ni la base |
| **APScheduler dentro de la API** | La imagen de PostgreSQL no trae `pg_cron`, y así no hace falta otro servicio |
| **Configuración por `.env`** | El servidor de producción aún no se conoce: todo lo que cambia entre ambientes es una variable |
| **uv para dependencias** | Un solo programa instala Python y las librerías, con versiones exactas en `uv.lock` |

---

## 16. Pruebas automáticas

Son pruebas de integración: llaman a la API de verdad (con `TestClient`, sin levantar el servidor) contra la base de datos de desarrollo con los datos de prueba.

**Antes de correrlas:**
1. La base encendida: `docker compose up -d` en la raíz.
2. En el `.env`: `CARGAR_DATOS_PRUEBA=true`, `CONTRASENA_DATOS_PRUEBA` con un valor (las pruebas inician sesión con ella) y `OPS_DB_USER` / `OPS_DB_PASSWORD` (para que la API les ponga esa contraseña al arrancar).
3. No hace falta tener la API arrancada.

```
uv run pytest
```

| Archivo | Qué revisa |
|---|---|
| `conftest.py` | Prepara el cliente HTTP, inicia sesión con los usuarios de prueba y vacía el contador de peticiones antes de cada prueba (con `POSTGRES_USER` / `POSTGRES_PASSWORD` del `.env`, porque el usuario de la API no puede tocar tablas) |
| `test_autenticacion.py` (7) | 401 sin token o con token inventado, inicio de sesión, mismo mensaje para contraseña incorrecta y correo inexistente, límite por IP, rotación y reutilización del refresh token, la cookie nunca sale en el cuerpo |
| `test_permisos.py` (17) | Cada rol recibe 403 en lo que no le toca y 200 en lo que sí |
| `test_recursos_ajenos.py` (5) | Un cliente no ve ni toca reservaciones ni datos de otro; recepción de otro hotel no ve la reservación |
| `test_reservaciones.py` (7) | Máximo 30 noches y 365 días, `Idempotency-Key`, máximo 2 pendientes, pago con la pasarela simulada, aviso sin firma rechazado, ciclo completo en recepción |
| `test_estructura_bd.py` (8) | Todos los SP públicos validan permisos, la API no toca tablas ni el esquema `interno`, ninguna rutina interna es `SECURITY DEFINER`, nada es del superusuario, la API no puede aprovisionar, `horiani_ops` solo puede aprovisionar y ningún rol ajeno (PUBLIC, o `anon` en Supabase) tiene permisos |
| `test_borde.py` (11) | IP real con y sin proxy, encabezado de la plataforma con prioridad y su respaldo, IP inválida descartada, límite separado por visitante detrás del proxy, contador compartido en la base, cuerpos de 2 MB con y sin `Content-Length` (413), webhook grande (413), cuerpo normal en trozos |
| `test_reglas.py` (9) | Tokens sin `rol`, `aud` o `iat` → 401; no se cambia el tipo de una habitación con reservaciones; la tarea de mantenimiento libera bloqueos viejos; una tarea ocupada por otra copia no se repite |
| `test_contacto.py` (20) | Mensaje válido llega a la bandeja, datos inválidos (400), hotel inexistente (404), campo trampa (201 sin guardar), Turnstile rechazado o sin token (400), 5 por hora por IP y 5 por día por correo (429), quién puede ver la bandeja, cambios de estado con bitácora, mensaje de otro hotel (404) |

**Las pruebas crean datos** (reservaciones en fechas al azar, que luego cancelan) en la base de desarrollo. No las corra contra producción.

Si falla una, pytest muestra cuál, en qué línea y qué respondió la API. Lo más común: la base apagada (`PoolTimeout`), faltan `OPS_DB_*` en el `.env` o `CONTRASENA_DATOS_PRUEBA` distinta a la que tenía la API al arrancar (401 en todas).

---

## 17. Protección contra abuso

| Qué | Límite | Respuesta |
|---|---|---|
| `POST /auth/iniciar-sesion` | 10 por minuto por IP **y** 5 por minuto por correo | 429 |
| `POST /auth/registro` | 5 por hora por IP | 429 |
| `POST /auth/renovar` | 30 por minuto por IP | 429 |
| `POST /auth/enlace-contrasena` y `/validar` | 10 por minuto por IP | 429 |
| Disponibilidad de habitaciones (2 rutas públicas) | 60 por minuto por IP | 429 |
| Validar un cupón | 20 por minuto por IP | 429 |
| Cálculos de Argon2 al mismo tiempo | 4 (los demás esperan su turno) | — |
| `POST /pagos/avisos/{pasarela}` (webhook) | 60 por minuto por IP | 429 |
| Tamaño del cuerpo, con o sin `Content-Length` | 1 MiB | 413 |
| Listas en el cuerpo (habitaciones, ítems…) | Un máximo por esquema | 400 |
| `POST /publico/contacto` | 5 por hora por IP **y** 5 por día por correo, más Turnstile y campo trampa | 429 / 400 |

**Encabezados que agrega a toda respuesta:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`; `Cache-Control: no-store` en `/auth/*`; y `Strict-Transport-Security` cuando `COOKIE_SEGURA=true`.

**El contador vive en PostgreSQL** (tabla `limite_peticion`, sin WAL), así que el límite es el mismo con una o con varias copias de la API y no se reinicia al desplegar. La tarea de las 03:00 borra los contadores viejos.

**IP real detrás de un proxy:** el límite, la bitácora y los refresh tokens usan `obtener_ip()` (`shared/utilidades/ip.py`), en este orden:
1. `ENCABEZADO_IP`: un encabezado de la plataforma que el visitante no puede falsificar. En FastAPI Cloud es `cf-connecting-ip`: la entrada es Cloudflare, que lo reescribe siempre y rechaza con 403 a quien intente mandarlo.
2. `PROXIES_CONFIABLES=N`: el valor `N` contando desde el final de `X-Forwarded-For`. Lo que el visitante escriba al principio de ese encabezado se ignora. En FastAPI Cloud el encabezado llega como `<inventado>, <IP real>, <Cloudflare>, <Istio>, <proxy interno>`, así que el respaldo es `4`.
3. Si no hay nada de eso (desarrollo), la conexión directa.

Cuidado: FastAPI Cloud arranca la API confiando en `X-Forwarded-For` y toma su **primer** valor, así que `request.client.host` ahí **sí** se puede falsificar. Nunca lo use directamente; use `obtener_ip()`. Para comprobar la configuración en un servidor nuevo, vea la prueba del README raíz (sección 15, demo en la nube, paso 6.3).

**Para agregar un límite a una ruta nueva:**
```python
from ....shared.middleware.limite_peticiones import limite_por_ip

r.add_api_route("/algo", c.algo, methods=["POST"],
                dependencies=[limite_por_ip("algo", 20, 60)])   # 20 por minuto por IP
```

---

## 18. Pendientes

| Pendiente | Detalle |
|---|---|
| Pasarela real | Cuando el cliente elija BAC o VisaNet (ver [sección 11](#11-pagos-en-línea)). Mientras tanto, producción usa `PASARELA=ninguna` |
| Envío de correos | Para mandar el enlace de contraseña y "olvidé mi contraseña" sin intervención del personal |
| Enumeración en el registro | `POST /auth/registro` responde distinto si el correo ya existe. Ocultarlo exige verificar el correo, así que espera al servicio de correo. Mitigado con 5 registros por hora por IP |
| Política de contraseñas | Lista de contraseñas comunes y obligar a cambiar la contraseña temporal de los empleados. Requiere cambios en el frontend |
| Bloqueo de cuenta como ataque | Alguien puede dejar fuera al dueño de una cuenta 15 minutos. Cambiarlo por retraso progresivo o CAPTCHA cuando exista el frontend |
| Más pruebas (H-07) | Cupones, reembolsos, webhook (monto, duplicado), inventario, lavandería, limpieza, enlaces de contraseña, concurrencia. Se agregan por módulo junto con la web |
| Access token tras cerrar sesión (H-10) | Sigue sirviendo hasta 15 minutos. La desactivación del usuario sí es inmediata |
| Ronda 2 de la auditoría del 1 dic | H-11 (largos de texto por columna), H-13, H-17, H-18, H-19 (renombrar archivos), H-20, H-22, H-25 a H-28, H-30 (id de petición en los logs) |
| Producción | Servidor, dominio y HTTPS por definir |