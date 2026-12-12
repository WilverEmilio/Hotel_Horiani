# Hotel Horiani

Sistema de gestión para **Hotel Horiani**, una cadena de 4 hoteles en Guatemala (el principal en Quetzaltenango) que hoy lleva reservaciones, pagos, personal e inventario en papel.

El sistema incluye:

- **Página web pública** con información de los hoteles, habitaciones y servicios.
- **Reservaciones en línea** (web y app móvil) con pago del anticipo por pasarela.
- **Panel administrativo** para recepción, administración, limpieza, lavandería e inventario.
- **App móvil** para clientes y personal.
- **API** que concentra la lógica y se comunica con la base de datos **solo por stored procedures**.

> **¿Es la primera vez que va a correr el proyecto?** Vaya directo a la [sección 7, Instalación paso a paso](#7-instalación-paso-a-paso). Está escrita para alguien que nunca ha usado estas herramientas.

---

## Contenido

1. [Estado del proyecto](#1-estado-del-proyecto)
2. [Fases y fechas de entrega](#2-fases-y-fechas-de-entrega)
3. [Tecnologías](#3-tecnologías)
4. [Arquitectura](#4-arquitectura)
5. [Estructura del repositorio](#5-estructura-del-repositorio)
6. [Requisitos](#6-requisitos)
7. [Instalación paso a paso](#7-instalación-paso-a-paso)
8. [Uso diario](#8-uso-diario)
9. [Variables de entorno](#9-variables-de-entorno)
10. [Usuarios de prueba](#10-usuarios-de-prueba)
11. [API](#11-api)
12. [Base de datos](#12-base-de-datos)
13. [Reglas de negocio principales](#13-reglas-de-negocio-principales)
14. [Seguridad](#14-seguridad)
15. [Puesta en producción](#15-puesta-en-producción)
16. [Convenciones de trabajo](#16-convenciones-de-trabajo)
17. [Pendientes con el cliente](#17-pendientes-con-el-cliente)
18. [Problemas comunes](#18-problemas-comunes)

---

## 1. Estado del proyecto

| Parte | Carpeta | Estado |
|---|---|---|
| Base de datos (tablas, stored procedures, datos de prueba) | `db/scripts` | ✅ Terminada y probada |
| Levantamiento con Docker | `docker-compose.yml` | ✅ Terminado |
| API (FastAPI) | `apps/api` | ✅ Terminada: 132 rutas en 15 módulos, tareas programadas, pasarela simulada y 64 pruebas automáticas |
| Auditoría de seguridad (29 nov 2026) | — | ✅ Corregidos los hallazgos altos y medios; los pendientes están en la [sección 17](#17-pendientes-con-el-cliente) |
| Auditoría del backend (1 dic 2026), ronda 1 | — | ✅ Corregidos H-01, H-03, H-04, H-05, H-14, H-15, H-16, H-21, H-24 y H-29 (lo necesario para desplegar). El resto, en la [sección 17](#17-pendientes-con-el-cliente) |
| Demo en la nube | Supabase + FastAPI Cloud | ✅ API y base desplegadas con datos de prueba ([sección 15](#demo-en-la-nube-supabase--fastapi-cloud)) |
| Página web pública | `apps/web` | 🟡 Páginas informativas hechas (inicio, habitaciones, sobre nosotros); falta conectarla a la API y el flujo de reservación |
| Panel administrativo | `apps/dashboard` | ⏳ Proyecto creado, sin pantallas |
| Tipos compartidos | `packages/shared-types` | ⏳ Creado, vacío |
| App móvil (React Native + Expo) | — | ⏳ Fase 3 |

---

## 2. Fases y fechas de entrega

| Fase | Contenido | Fecha límite |
|---|---|---|
| **Fase 1** | Base de datos + API (backend) | Lunes 30 de noviembre de 2026, 23:59 |
| **Fase 2** | Frontend: página web, reservaciones y panel administrativo | 14 de diciembre de 2026 |
| **Fase 3** | App móvil | 28 de diciembre de 2026 |

---

## 3. Tecnologías

| Parte | Tecnología |
|---|---|
| Base de datos | PostgreSQL 16 (Docker), lógica en stored procedures PL/pgSQL |
| API | Python 3.12 + FastAPI, Pydantic (validación), psycopg 3 asíncrono, sin ORM |
| Seguridad de la API | Argon2id (contraseñas), PyJWT (access token), refresh token rotativo |
| Tareas programadas | APScheduler (dentro de la API) |
| Dependencias de Python | [uv](https://docs.astral.sh/uv/) (instala también Python 3.12) |
| Calidad de código | Ruff (revisión de estilo y errores) |
| Página web | Astro 7 con islas de React 19 (GSAP y Motion para animaciones) |
| Reservaciones (dentro de la web) | React 19 + TypeScript |
| Panel administrativo | React 19 + TypeScript + Vite |
| App móvil | React Native + Expo (clientes y personal) |
| Monorepo | pnpm workspaces + `concurrently` |
| Pagos | Pasarela BAC o VisaNet (por definir con el cliente); mientras tanto, pasarela simulada |

---

## 4. Arquitectura

```mermaid
flowchart LR
    subgraph Clientes
        WEB["Página web<br/>Astro + React"]
        DASH["Panel administrativo<br/>React + Vite"]
        MOV["App móvil<br/>React Native + Expo"]
    end
    subgraph Servidor
        API["API FastAPI<br/>JWT, validación,<br/>tareas programadas"]
        DB[("PostgreSQL 16<br/>43 tablas<br/>137 stored procedures")]
    end
    PAS["Pasarela de pago<br/>BAC / VisaNet"]

    WEB -- HTTPS / JSON --> API
    DASH -- HTTPS / JSON --> API
    MOV -- HTTPS / JSON --> API
    API -- "solo SELECT sp_*(...)" --> DB
    API -- cobro --> PAS
    PAS -- "aviso (webhook)" --> API
```

Principios:

- **Ninguna aplicación toca la base directamente**; solo la API.
- **La API no puede leer ni escribir tablas**: su usuario de base de datos solo puede ejecutar stored procedures. Las reglas críticas (no reservar doble, no cobrar de más, permisos por hotel) las hace cumplir la base de datos.
- **Un solo backend para web, panel y móvil.**
- La base de datos guarda todo en hora de Guatemala (`America/Guatemala`) y en quetzales.

---

## 5. Estructura del repositorio

```
hotel_horiani/
├── apps/
│   ├── api/                   # API FastAPI (Python) — ver apps/api/README.md
│   │   ├── app/
│   │   │   ├── main.py        #   punto de entrada
│   │   │   ├── aplicacion.py  #   arma FastAPI: CORS, errores, rutas
│   │   │   ├── config/        #   variables de entorno y conexión a la base
│   │   │   ├── modulos/       #   un módulo por área (rutas, controladores, servicios, repositorios, esquemas)
│   │   │   ├── shared/        #   código común: errores, middleware, esquemas y utilidades
│   │   │   ├── job/           #   tareas programadas
│   │   │   └── semillas/      #   contraseñas de prueba y administrador (con el usuario OPS)
│   │   ├── tests/             #   pruebas automáticas (pytest)
│   │   ├── pyproject.toml     #   dependencias de Python
│   │   ├── uv.lock            #   versiones exactas (no editar a mano)
│   │   └── .python-version    #   3.12
│   ├── web/                   # Página pública (Astro + React)
│   └── dashboard/             # Panel administrativo (React + Vite)
├── packages/
│   └── shared-types/          # Tipos TypeScript compartidos entre web, panel y móvil
├── db/
│   ├── README.md              # Documentación completa de la base de datos
│   └── scripts/
│       ├── 001 … 014          #   estructura: tablas, índices, permisos, usuario de la API
│       ├── 020 … 034          #   stored procedures por módulo
│       ├── 080_propietario.sql #  pasa tablas y stored procedures a un dueño sin superusuario
│       ├── 090_semilla.sh     #   carga los datos de prueba si CARGAR_DATOS_PRUEBA=true
│       └── semilla/
├── docker-compose.yml         # PostgreSQL 16
├── .env.example               # Plantilla de variables de entorno
├── .gitattributes             # Obliga a los .sh y .sql a usar finales de línea de Linux (LF)
├── package.json               # Script "pnpm dev" que levanta API + web + panel
└── pnpm-workspace.yaml
```

---

## 6. Requisitos

| Programa | Versión | Para qué | ¿Obligatorio? |
|---|---|---|---|
| Git | Cualquiera reciente | Descargar el código | Sí |
| Docker Desktop (Windows / macOS) o Docker Engine (Linux) | Docker 24 o superior, con `docker compose` | Correr la base de datos | Sí |
| uv | 0.5 o superior | Instalar Python 3.12 y las dependencias de la API | Sí (para la API) |
| Node.js | LTS: 22 o superior | Web y panel | Solo para el frontend |
| pnpm | 9 o superior | Dependencias de la web y el panel | Solo para el frontend |
| Editor de código | — | Por ejemplo, Visual Studio Code | Recomendado |

**No hace falta instalar Python por separado:** uv descarga Python 3.12 automáticamente la primera vez. **Tampoco hace falta instalar PostgreSQL:** corre dentro de Docker.

Espacio en disco: unos 3 GB (Docker Desktop, la imagen de PostgreSQL, Python y las dependencias de Node).

---

## 7. Instalación paso a paso

Esta guía lleva el proyecto desde cero hasta tener la API funcionando en su computadora. Siga los pasos **en orden** y no se salte las comprobaciones: cada una confirma que el paso anterior quedó bien.

Los comandos se escriben en una **terminal**:

| Sistema | Qué terminal usar |
|---|---|
| **Windows** | **PowerShell**. Búsquelo en el menú Inicio como "PowerShell". También sirve la terminal integrada de Visual Studio Code (menú *Terminal → New Terminal*) |
| **macOS** | La aplicación **Terminal** |
| **Linux** | La terminal de su distribución |

Cuando un comando es distinto según el sistema, aparece en dos bloques: **Windows (PowerShell)** y **macOS / Linux**.

> **Importante:** después de instalar un programa, **cierre la terminal y abra una nueva**. Si no lo hace, la terminal no reconoce el programa recién instalado y el comando da error.

---

### Paso 1. Instalar Git

Git sirve para descargar el código desde GitHub.

**Windows:**
1. Descárguelo de <https://git-scm.com/download/win>.
2. Ejecute el instalador y deje **todas las opciones por defecto** (Next, Next… Install).

**macOS:** en la Terminal ejecute `xcode-select --install` y acepte.

**Linux (Ubuntu / Debian):** `sudo apt update && sudo apt install -y git`

**Comprobación** (en una terminal nueva):
```
git --version
```
Debe mostrar algo como `git version 2.47.0`.

---

### Paso 2. Instalar Docker

Docker corre la base de datos PostgreSQL dentro de un "contenedor", sin instalar PostgreSQL en su computadora.

**Windows:**
1. Descargue **Docker Desktop** de <https://www.docker.com/products/docker-desktop/>.
2. Ejecute el instalador. Deje marcada la opción **"Use WSL 2 instead of Hyper-V"**.
3. **Reinicie la computadora** cuando lo pida.
4. Abra **Docker Desktop** desde el menú Inicio, acepte los términos y espere a que la ballena de la barra de tareas deje de moverse y diga **"Engine running"**. Puede omitir el inicio de sesión (*Skip*).

> Si Docker Desktop dice que falta WSL o que la virtualización no está habilitada, vea [Problemas comunes](#18-problemas-comunes).

**macOS:** descargue Docker Desktop de la misma página (elija Apple Silicon o Intel, según su Mac), arrástrelo a Aplicaciones y ábralo.

**Linux:** siga la guía oficial de Docker Engine para su distribución: <https://docs.docker.com/engine/install/>. Después, para usar Docker sin `sudo`: `sudo usermod -aG docker $USER` y cierre sesión.

**Comprobación:**
```
docker --version
docker compose version
```
Deben mostrar las versiones, por ejemplo `Docker version 27.3.1` y `Docker Compose version v2.30.3`.

> **Docker Desktop tiene que estar abierto** cada vez que trabaje en el proyecto. Si está cerrado, los comandos `docker` fallan con un error como `cannot connect to the Docker daemon`.

---

### Paso 3. Instalar uv (para la API)

uv instala Python 3.12 y todas las librerías de la API con un solo comando.

**Windows (PowerShell):**
```powershell
powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
```

**macOS / Linux:**
```bash
curl -LsSf https://astral.sh/uv/install.sh | sh
```

**Cierre la terminal y abra una nueva.** Luego compruebe:
```
uv --version
```
Debe mostrar algo como `uv 0.9.0`.

---

### Paso 4. Instalar Node.js y pnpm (solo para la web y el panel)

Si solo va a trabajar con la API, puede saltarse este paso y volver a él después.

1. Descargue **Node.js LTS** de <https://nodejs.org/> e instálelo con las opciones por defecto.
2. Cierre la terminal, abra una nueva e instale pnpm:
   ```
   npm install -g pnpm
   ```

**Comprobación:**
```
node --version
pnpm --version
```
Deben mostrar, por ejemplo, `v22.11.0` y `9.15.0` (o superiores).

> En Windows, si `pnpm --version` dice que *la ejecución de scripts está deshabilitada en este sistema*, vea [Problemas comunes](#18-problemas-comunes).

---

### Paso 5. Descargar el proyecto

Elija una carpeta donde guardar el proyecto, por ejemplo `Documentos`, y ejecute:

**Windows (PowerShell):**
```powershell
cd $HOME\Documents
git clone https://github.com/WilverEmilio/hotel_horiani.git
cd hotel_horiani
```

**macOS / Linux:**
```bash
cd ~
git clone https://github.com/WilverEmilio/hotel_horiani.git
cd hotel_horiani
```

**Comprobación:** al listar los archivos (`ls`) deben aparecer `apps`, `db`, `docker-compose.yml`, `.env.example` y `README.md`.

> **De aquí en adelante, todos los comandos se ejecutan desde la carpeta `hotel_horiani`** (la raíz del proyecto), salvo cuando se indique otra.

---

### Paso 6. Crear el archivo `.env`

El archivo `.env` guarda las contraseñas y la configuración. **No se sube a GitHub**, así que cada persona crea el suyo a partir de la plantilla `.env.example`.

**6.1 Copiar la plantilla:**

**Windows (PowerShell):**
```powershell
Copy-Item .env.example .env
```

**macOS / Linux:**
```bash
cp .env.example .env
```

**6.2 Generar cuatro valores secretos.** Ejecute este comando **cuatro veces** y copie cada resultado en un bloc de notas:
```
uv run --no-project python -c "import secrets; print(secrets.token_urlsafe(32))"
```
La primera vez tarda un poco, porque uv descarga Python. Cada ejecución muestra un texto distinto, parecido a `q3Zt8xV0b1kR7mN2pL5sW9yC4hJ6dF0aE8uI2oT1gB3`.

**6.3 Llenar el `.env`.** Ábralo con su editor (en Visual Studio Code: `code .env`) y complete las **cinco líneas marcadas con OBLIGATORIO**:

| Variable | Qué poner |
|---|---|
| `POSTGRES_PASSWORD` | El primer valor generado |
| `API_DB_PASSWORD` | El segundo valor generado |
| `OPS_DB_PASSWORD` | El tercer valor generado. Es la contraseña del usuario de semillas (`horiani_semillas`), que pone las contraseñas de prueba y crea el administrador |
| `JWT_SECRETO` | El cuarto valor generado (tiene que tener al menos 32 caracteres) |
| `CONTRASENA_DATOS_PRUEBA` | Una contraseña que **usted elija** (mínimo 8 caracteres, por ejemplo `Horiani-Pruebas-2026`). Es la que usarán todos los usuarios de prueba para iniciar sesión. Anótela |

El resto ya trae valores que funcionan en desarrollo. Así debe verse el inicio del archivo, con sus propios valores:
```dotenv
POSTGRES_USER=horiani
POSTGRES_PASSWORD=q3Zt8xV0b1kR7mN2pL5sW9yC4hJ6dF0aE8uI2oT1gB3
POSTGRES_DB=hotel_horiani
POSTGRES_PORT=5432
API_DB_USER=horiani_app
API_DB_PASSWORD=Hn4pQ8rT2vX6zB0dF3gJ7kM1nP5sV9wY2aC6eG0iK4m
OPS_DB_USER=horiani_semillas
OPS_DB_PASSWORD=Zx7cV2bN5mQ9wE3rT6yU1iO4pA8sD0fG2hJ5kL7zX9c
CARGAR_DATOS_PRUEBA=true
CONTRASENA_DATOS_PRUEBA=Horiani-Pruebas-2026
...
JWT_SECRETO=Lm7nB2vC9xZ4aS6dF1gH8jK3lQ5wE0rT7yU2iO9pA4s
```

Reglas del archivo:
- **Sin espacios** alrededor del `=` y **sin comillas**.
- Una variable por línea. Las líneas que empiezan con `#` son comentarios.
- **Guarde el archivo** antes de seguir.

> Si ya tiene otro PostgreSQL instalado en su computadora, cambie `POSTGRES_PORT=5432` por `POSTGRES_PORT=5433`.

La explicación de todas las variables está en la [sección 9](#9-variables-de-entorno).

---

### Paso 7. Levantar la base de datos

Con Docker Desktop abierto, desde la raíz del proyecto:

```
docker compose up -d
```

La primera vez, Docker descarga la imagen de PostgreSQL 16 (unos 150 MB) y luego ejecuta los scripts de `db/scripts`, que crean las tablas, los stored procedures y los datos de prueba. **Tarda entre 30 segundos y 2 minutos.**

**Comprobación 1. El contenedor está sano:**
```
docker compose ps
```
Repita el comando hasta que la columna `STATUS` diga **`Up … (healthy)`**. Si dice `(health: starting)`, espere unos segundos más.

**Comprobación 2. Los scripts terminaron sin errores:**
```
docker compose logs postgres
```
Al final debe aparecer `database system is ready to accept connections` y **ninguna** línea con `ERROR` o `FATAL`.

**Comprobación 3. Se aplicaron todos los scripts:**
```
docker compose exec postgres psql -U horiani -d hotel_horiani -c "SELECT count(*) FROM version_esquema;"
```
Debe dar **31** (30 scripts más la carga de datos de prueba). Si cambió `POSTGRES_USER` o `POSTGRES_DB` en el `.env`, use esos valores en lugar de `horiani` y `hotel_horiani`.

> Si aparece `password authentication failed`, `role "…" does not exist` o el contenedor no queda `healthy`, vea [Problemas comunes](#18-problemas-comunes).

---

### Paso 8. Instalar las dependencias de la API

```
cd apps/api
uv sync
```

uv lee `pyproject.toml` y `uv.lock`, descarga Python 3.12 si no lo tiene, crea el entorno virtual `apps/api/.venv` e instala FastAPI, psycopg, Argon2, PyJWT, APScheduler, Ruff, pytest y lo demás, con las versiones exactas del `uv.lock`.

**Comprobación:** al final debe decir algo como `Installed 74 packages` (el número puede variar) y ningún `error`.

---

### Paso 9. Arrancar la API

Desde `apps/api`:
```
uv run fastapi dev app/main.py
```

Debe ver algo parecido a esto:
```
 ⚡️ Starting FastAPI in development mode
 🌐 Server started at http://127.0.0.1:8000
    Documentation at http://127.0.0.1:8000/docs
...
INFO:     Uvicorn running on http://127.0.0.1:8000 (Press CTRL+C to quit)
INFO:     Waiting for application startup.
... INFO horiani.semillas: Contraseña de prueba definida para 90 usuarios
... INFO apscheduler.scheduler: Scheduler started
... INFO horiani.jobs: Tareas programadas iniciadas
INFO:     Application startup complete.
```

- `Contraseña de prueba definida para 90 usuarios` aparece **solo la primera vez**: es cuando la API pone la contraseña `CONTRASENA_DATOS_PRUEBA` a los usuarios de prueba. Las siguientes veces ya no sale, porque ya la tienen.
- Las líneas `Adding job tentatively` de APScheduler son normales.
- **Deje esta terminal abierta** mientras use la API. Para detenerla, presione `Ctrl + C`.

**Comprobación 1. La API ve la base de datos.** Abra en el navegador <http://localhost:8000/health>. Debe mostrar:
```json
{"mensaje":"API funcionando correctamente","datos":{"baseDeDatos":"ok"}}
```

**Comprobación 2. Iniciar sesión desde la documentación interactiva:**
1. Abra <http://localhost:8000/docs>. Aparece la lista de todas las rutas, agrupadas por módulo.
2. Busque **`POST /api/v1/auth/iniciar-sesion`**, ábrala y pulse **Try it out**.
3. En el cuerpo escriba:
   ```json
   { "correo": "admin@horiani.test", "contrasena": "<la de CONTRASENA_DATOS_PRUEBA>" }
   ```
   (con la contraseña que puso en el paso 6.3) y pulse **Execute**. Debe responder **200**, con un `accessToken` en la respuesta.
4. Copie el `accessToken` (sin comillas), pulse el botón **Authorize** (el candado de arriba a la derecha), péguelo y pulse **Authorize**.
5. Pruebe `GET /api/v1/auth/perfil` → **200** con `"rol": "administrador"`.

**Comprobación 3. Pruebas automáticas.** Abra **otra terminal** (deje la de la API abierta o ciérrela, da igual) y, desde `apps/api`:
```
uv run pytest
```
Deben pasar todas, en unos segundos:
```
tests/test_autenticacion.py .......                                      [ 10%]
tests/test_borde.py ...........                                          [ 28%]
tests/test_estructura_bd.py ........                                     [ 40%]
tests/test_permisos.py .................                                 [ 67%]
tests/test_recursos_ajenos.py .....                                      [ 75%]
tests/test_reglas.py .........                                           [ 89%]
tests/test_reservaciones.py .......                                      [100%]
============================== 64 passed in 6.0s ===============================
```
Cada `.` es una prueba que pasó; una `F` es una que falló (abajo aparece cuál y por qué). Si `test_ciclo_completo_en_recepcion` sale con `s` (*skipped*), es porque hoy ya no quedan habitaciones libres en los datos de prueba: no es un error.

**¡Listo! La API está funcionando.** Para la web y el panel, siga con el paso 10.

---

### Paso 10. Web y panel (opcional)

Abra **otra terminal** (deje la de la API abierta) y, desde la **raíz** del proyecto:

```
pnpm install
```

Luego, cada aplicación en su propia terminal:

```
pnpm --filter web dev
```
```
pnpm --filter dashboard dev
```

| Aplicación | Dirección |
|---|---|
| Página web | <http://localhost:4321> |
| Panel administrativo | <http://localhost:5173> |
| API | <http://localhost:8000> (documentación en `/docs`) |

### Paso 11. Todo junto con un solo comando (opcional)

Con la base levantada (paso 7) y las dependencias instaladas (pasos 8 y 10), desde la raíz:
```
pnpm dev
```
Levanta la API, la web y el panel en la misma terminal. Cada línea lleva un prefijo de color: `[API]`, `[WEB]` o `[DASH]`. `Ctrl + C` detiene los tres.

---

## 8. Uso diario

Una vez instalado, no hay que repetir la instalación. Estos son los comandos del día a día:

| Quiero… | Comando | Desde |
|---|---|---|
| Encender la base de datos | `docker compose up -d` (con Docker Desktop abierto) | Raíz |
| Apagar la base sin perder datos | `docker compose stop` | Raíz |
| Arrancar la API | `uv run fastapi dev app/main.py` | `apps/api` |
| Arrancar todo | `pnpm dev` | Raíz |
| Revisar el estilo del código de la API | `uv run ruff check app tests` | `apps/api` |
| Correr las pruebas automáticas | `uv run pytest` (o `uv run pytest -v` para ver el nombre de cada una) | `apps/api` |
| Ver los logs de la base | `docker compose logs -f postgres` (`Ctrl + C` para salir) | Raíz |
| Abrir una consola SQL | `docker compose exec postgres psql -U horiani -d hotel_horiani` (`\q` para salir) | Raíz |
| Crear el administrador de producción | `uv run python -m app.semillas.administrador correo@dominio.com` (necesita `OPS_DB_USER` / `OPS_DB_PASSWORD`) | `apps/api` |
| Poner la contraseña a los usuarios de prueba a mano (por ejemplo, en una base en la nube) | `uv run python -m app.semillas.usuarios_prueba` | `apps/api` |

### Después de descargar cambios (`git pull`)

| Si cambió… | Haga |
|---|---|
| `apps/api/pyproject.toml` o `uv.lock` | `uv sync` en `apps/api` |
| Algún `package.json` o `pnpm-lock.yaml` | `pnpm install` en la raíz |
| Algún archivo de `db/scripts` | Recrear la base (ver abajo) |
| `.env.example` | Comparar con su `.env` y agregar las variables nuevas |

### Recrear la base de datos desde cero

Los scripts de `db/scripts` **solo se ejecutan cuando la base está vacía**. Para aplicar cambios en los scripts, o para volver a los datos de prueba originales:
```
docker compose down -v
docker compose up -d
```
> ⚠️ `down -v` **borra todos los datos** de la base. Después, al arrancar la API, se vuelven a poner las contraseñas de prueba.

### Conectarse con un programa gráfico (DBeaver, pgAdmin)

| Campo | Valor |
|---|---|
| Host | `127.0.0.1` |
| Puerto | El de `POSTGRES_PORT` (por defecto `5432`) |
| Base de datos | `hotel_horiani` |
| Usuario / contraseña | `POSTGRES_USER` / `POSTGRES_PASSWORD` del `.env` |

Con el usuario de la API (`API_DB_USER`) **no** se pueden ver tablas: es lo esperado, porque ese usuario solo ejecuta stored procedures.

---

## 9. Variables de entorno

Todas van en el archivo `.env` de la **raíz** del proyecto. Las leen Docker (base de datos) y la API. La plantilla con comentarios es `.env.example`.

### Base de datos

| Variable | Obligatoria | Valor de ejemplo | Para qué |
|---|---|---|---|
| `POSTGRES_USER` | Sí | `horiani` | Usuario dueño de la base: crea tablas y stored procedures. **No lo usa la API** |
| `POSTGRES_PASSWORD` | Sí | (aleatoria) | Contraseña del dueño |
| `POSTGRES_DB` | Sí | `hotel_horiani` | Nombre de la base. **No la deje vacía**: la API la necesita |
| `POSTGRES_PORT` | No (`5432`) | `5432` | Puerto en su computadora. Cámbielo si ya hay otro PostgreSQL |
| `API_DB_USER` | Sí | `horiani_app` | Usuario con el que se conecta la API. Solo ejecuta stored procedures. Debe ser distinto de `POSTGRES_USER` |
| `API_DB_PASSWORD` | Sí | (aleatoria) | Contraseña del usuario de la API |
| `OPS_DB_USER` | En desarrollo | `horiani_semillas` | Usuario de aprovisionamiento: solo puede crear el primer administrador y poner las contraseñas de prueba. Distinto de `API_DB_USER` y de `POSTGRES_USER`. **Nunca va en el servidor de la API** |
| `OPS_DB_PASSWORD` | En desarrollo | (aleatoria) | Contraseña del usuario de aprovisionamiento |
| `CARGAR_DATOS_PRUEBA` | No (`false`) | `true` | `true` carga datos de prueba al crear la base. **`false` en producción** |
| `CONTRASENA_DATOS_PRUEBA` | Con datos de prueba | (la que usted elija) | Contraseña que la API pone a los usuarios de prueba. Mínimo 8 caracteres. No viene en `.env.example` a propósito |

> `POSTGRES_*`, `API_DB_*`, `OPS_DB_*` y `CARGAR_DATOS_PRUEBA` **solo se aplican la primera vez** que se crea la base. Si los cambia después, tiene que recrear la base (`docker compose down -v`).

### API

| Variable | Por defecto | Para qué |
|---|---|---|
| `ENTORNO` | `desarrollo` | `desarrollo`, `pruebas` o `produccion`. En producción se ocultan `/docs` y `/openapi.json`, y no se ponen contraseñas de prueba |
| `DB_HOST` | `127.0.0.1` | Dónde está PostgreSQL visto desde la API |
| `DB_POOL_MIN` / `DB_POOL_MAX` | `2` / `10` | Conexiones abiertas a la base |
| `ENCABEZADO_IP` | (vacío) | Encabezado propio de la plataforma con la IP real del visitante, que el visitante no puede falsificar. Tiene prioridad sobre `PROXIES_CONFIABLES`. En FastAPI Cloud: `cf-connecting-ip`. En desarrollo, vacío |
| `PROXIES_CONFIABLES` | `0` | Respaldo de `ENCABEZADO_IP`: cuántos proxies hay delante de la API. Con `N`, la IP se toma del valor `N` contando desde el final de `X-Forwarded-For`. En desarrollo, `0`; en FastAPI Cloud, `4`. Nunca ponga más de los que hay: el visitante podría inventarse su IP |
| `JWT_SECRETO` | — (**obligatoria**) | Firma de los access tokens. Mínimo 32 caracteres, aleatoria. Si se cambia, se cierran todas las sesiones |
| `JWT_MINUTOS_ACCESO` | `15` | Duración del access token |
| `REFRESH_DIAS` | `7` | Duración del refresh token (la sesión) |
| `COOKIE_NOMBRE` | `horiani_refresh` | Nombre de la cookie del refresh token (web) |
| `COOKIE_DOMINIO` | (vacío) | Dominio de la cookie. Vacío = el de la API |
| `COOKIE_SEGURA` | `false` | `true` = la cookie solo viaja por HTTPS. **Obligatorio `true` en producción** |
| `COOKIE_SAMESITE` | `lax` | `lax`, `strict` o `none` (`none` exige `COOKIE_SEGURA=true`) |
| `ORIGENES_CORS` | `http://localhost:4321,http://localhost:5173` | Direcciones de la web y el panel que pueden llamar a la API, separadas por coma. No se permite `*`, y en producción todas deben usar `https://` |
| `URL_API` | `http://localhost:8000` | Dirección pública de la API (para la página de pago simulada) |
| `URL_WEB` | `http://localhost:4321` | Dirección de la web (a dónde vuelve el cliente después de pagar y los enlaces de contraseña) |
| `TURNSTILE_SECRETO` | (vacío) | Clave secreta de Cloudflare Turnstile para el formulario de contacto. Vacía = no se verifica (solo desarrollo y pruebas); **obligatoria en producción** |
| `PASARELA` | `simulada` | `simulada` (página de pago de prueba; **no se permite en producción**) o `ninguna` (sin pagos en línea: el anticipo se cobra en el hotel) |
| `PASARELA_SECRETO_WEBHOOK` | (vacío) | Clave para firmar los avisos de la pasarela. Vacía solo en desarrollo; **obligatoria** en pruebas y producción, salvo con `PASARELA=ninguna` |
| `ENLACE_CONTRASENA_HORAS` | `24` | Vigencia del enlace para definir contraseña (1 a 72) |
| `TAREAS_ACTIVAS` | `true` | Activa las tareas programadas. Con varias copias de la API se puede dejar en `true` en todas: un candado en la base hace que cada tarea corra una sola vez |

---

## 10. Usuarios de prueba

Existen solo si `CARGAR_DATOS_PRUEBA=true`. **Todos usan la contraseña que usted puso en `CONTRASENA_DATOS_PRUEBA`**, que la API les pone al arrancar en desarrollo (con el usuario `OPS_DB_USER`).

> ⚠️ Una copia del sistema con datos de prueba **nunca debe quedar expuesta a internet**: cualquiera que conozca esa contraseña entra como administrador.

| Correo | Rol | Puede |
|---|---|---|
| `admin@horiani.test` | Administrador | Todo, en los 4 hoteles |
| `oficinista@horiani.test` | Oficinista | Recepción, asistencia, cupones, reembolsos, reportes y mantenimiento (Hotel Horiani) |
| `recepcion@horiani.test`, `recepcion2@horiani.test` | Operador | Reservaciones, check-in y check-out, cobros, clientes, limpieza y mantenimiento (Hotel Horiani) |
| `recepcion.sede2@horiani.test` … `recepcion.sede4@horiani.test` | Operador | Lo mismo, en su sede |
| `limpieza@horiani.test` | Limpieza | Tareas de limpieza, colocar blancos, consumir insumos, reportar daños |
| `lavanderia@horiani.test` | Lavandería | Lotes de lavandería y bajas de blancos |
| `cliente@horiani.test`, `cliente1@correo.test` … `cliente80@correo.test` | Cliente | Reservar, pagar y ver sus reservaciones |

Datos incluidos: 4 hoteles (46 habitaciones), 401 clientes, unas 2 600 reservaciones (pasadas y futuras), más de 4 000 pagos, cupones `BIENVENIDA10`, `XELA50` y `NAVIDAD15`, asistencia, inventario, limpieza y mantenimiento. Detalle en [`db/README.md`](db/README.md#12-datos-de-prueba).

> Las fechas de los datos de prueba se calculan a partir del día en que se crea la base. Por eso las fechas cercanas casi siempre tienen reservaciones: para probar bloqueos o reservaciones nuevas, use fechas de varios meses adelante.

---

## 11. API

**La documentación completa está en [`apps/api/README.md`](apps/api/README.md)**: estructura por capas, cómo viaja una petición, formato de respuestas y errores, autenticación, todas las rutas, pagos, tareas programadas y cómo agregar un módulo nuevo.

Resumen:

| | |
|---|---|
| Dirección base | `http://localhost:8000/api/v1` |
| Documentación interactiva | <http://localhost:8000/docs> (solo fuera de producción) |
| Formato | JSON con claves en **camelCase** |
| Respuesta correcta | `{ "mensaje": "...", "datos": ... }` |
| Error | `{ "codigo": "...", "mensaje": "...", "detalles": [...] }` |
| Autenticación | `Authorization: Bearer <accessToken>`; refresh token en cookie (web) o en el cuerpo (móvil, con `X-Cliente: movil`) |
| Módulos | autenticación, usuarios, hoteles, habitaciones, reservaciones, pagos, clientes, empleados (turnos y asistencia), inventario y lavandería, limpieza, mantenimiento, cupones, contenido web, reportes, bitácora |
| Tareas programadas | Vencer reservaciones sin pago (cada minuto) y sincronizar mantenimiento (00:05) |

---

## 12. Base de datos

**Toda la documentación de la base está en [`db/README.md`](db/README.md)**: cómo se ejecutan los scripts, convenciones, seguridad, contrato con la API, diagrama entidad-relación, ciclos de vida, matriz de permisos, catálogo de los 137 stored procedures, decisiones técnicas, pruebas y diccionario de datos.

| | |
|---|---|
| Motor | PostgreSQL 16 |
| Tablas | 42 en 7 áreas: seguridad, hoteles y habitaciones, clientes y personal, reservaciones y pagos, inventario y lavandería, limpieza y mantenimiento, bitácora y contenido web |
| Stored procedures | 137 públicos (135 para la API y 2 de aprovisionamiento, solo para `horiani_ops`) + 31 rutinas internas, todos de un dueño **sin superusuario** (`horiani_owner`) |
| Acceso | La API solo ejecuta stored procedures; no tiene permisos sobre tablas |
| Errores | SQLSTATE propio `HH401`, `HH403`, `HH404`, `HH409`, `HH422`, `HH423` → mismo código HTTP |
| Concurrencia | Restricciones de exclusión sobre rangos de fechas + bloqueos de fila: imposible reservar dos veces la misma habitación |

```mermaid
erDiagram
    hotel ||--o{ tipo_habitacion : tiene
    tipo_habitacion ||--o{ habitacion : agrupa
    hotel ||--o{ reservacion : recibe
    cliente ||--o{ reservacion : hace
    reservacion ||--o{ reservacion_habitacion : incluye
    habitacion ||--o{ reservacion_habitacion : ocupa
    reservacion_habitacion ||--o{ reservacion_noche : precio_por_noche
    reservacion ||--o{ pago : recibe
    cupon |o--o{ reservacion : descuenta
    usuario |o--o| cliente : cuenta
    usuario |o--o| empleado : cuenta
    rol ||--o{ usuario : define
    empleado ||--o{ empleado_hotel : trabaja_en
    hotel ||--o{ articulo : inventario
    habitacion ||--o{ tarea_limpieza : limpieza
    habitacion ||--o{ bloqueo_habitacion : mantenimiento
```

(Diagrama resumido; el completo está en el README de la base.)

---

## 13. Reglas de negocio principales

Acordadas con el cliente. La versión completa está en el documento de reglas de negocio del proyecto, y su implementación en el README de la base.

**Reservaciones**
- Se necesita cuenta para reservar en línea. En recepción se puede registrar un cliente sin cuenta.
- Una reservación puede tener varias habitaciones, todas con las mismas fechas.
- El cliente puede escoger el número de habitación o dejar que el sistema asigne una libre.
- Check-in a cualquier hora desde el día de entrada; check-out a las **11:00**.
- Al reservar en línea, la habitación queda apartada **15 minutos** para pagar el anticipo. Si no se paga, la reservación expira y la habitación se libera.
- Límites: máximo **30 noches** por reservación, hasta **365 días** de anticipación y máximo **2 reservaciones sin pagar** por cliente en línea (recepción no tiene este último límite).
- Si el huésped ya hizo check-in y se le cambia de habitación, la nueva debe estar disponible y pasa a ocupada; la que deja pasa a limpieza.

**Precios y pagos**
- Precios **fijos** por tipo de habitación, **con IVA incluido**. Solo el administrador los cambia; para feriados hay tarifas especiales por fechas.
- **Un solo total** por reservación. Anticipo del **50 %** (redondeado hacia arriba al centavo; ejemplo: Q85.00 → Q42.50), pagado en línea por pasarela o en el hotel. El resto se paga en el hotel antes del check-out.
- IVA desglosado solo como información: `base = total / 1.12`, `IVA = total − base`. No hay facturación electrónica por ahora.
- La reservación se confirma solo cuando la pasarela avisa al servidor que el pago fue aprobado. No se guardan datos de tarjeta.
- Los únicos descuentos son **cupones** (porcentaje o monto fijo; para toda la cadena, un hotel o un tipo de habitación).

**Personal**
- Roles: administrador, oficinista, operador, limpieza, lavandería (y cliente). Qué puede hacer cada rol está en tablas y se puede cambiar sin programar.
- El administrador ve los 4 hoteles; el resto del personal, solo los hoteles donde trabaja.
- Turnos fijos por hotel (A 08:00–13:00, B 13:00–15:00, C 15:00–18:00, D 18:00–08:00). La asistencia la marca el administrador u oficinista: asistió, llegada tarde, faltó, permiso, descanso, vacaciones, suspensión.

**Operación**
- Al hacer check-out la habitación pasa a limpieza automáticamente.
- Inventario por hotel (sin traslados entre hoteles): insumos (jabón, papel, productos de limpieza) y blancos (toallas, sábanas, fundas). Los blancos se siguen por ubicación: bodega → habitaciones → lavandería → bodega, con registro de faltantes.
- Una habitación en mantenimiento se bloquea por fechas y no se puede reservar. Cuando el bloqueo termina, la habitación vuelve sola a disponible (tarea de las 00:05).
- Recepción ve y edita a los clientes de los 4 hoteles, pero solo el oficinista y el administrador pueden cambiar su documento o desactivarlos.
- Todo cambio queda en la bitácora (quién, qué, cuándo, desde qué IP, valor anterior y nuevo).

---

## 14. Seguridad

- **Credenciales solo en `.env`**, nunca en el código ni en los scripts. `.env` está en `.gitignore`.
- **Usuarios de base de datos separados:** el dueño (solo para crear la base), el de la API (solo ejecuta stored procedures) y el de semillas (solo crea el primer administrador y pone las contraseñas de prueba; la API no puede hacer eso).
- **Sin SQL armado con texto:** la API llama stored procedures con parámetros, y los stored procedures no usan SQL dinámico.
- **Contraseñas con Argon2id**, calculadas en la API: la base nunca recibe la contraseña.
- **Access token corto (15 min) + refresh token rotativo** (7 días) guardado como hash. Reutilizar un refresh token cierra todas las sesiones del usuario.
- **5 intentos fallidos** de inicio de sesión bloquean la cuenta 15 minutos. Con contraseña incorrecta la respuesta es siempre la misma, exista o no la cuenta, para que no se pueda averiguar qué correos están registrados.
- **Límite de peticiones** por IP (y por correo en el inicio de sesión): 429 al pasarse. El contador vive en PostgreSQL, así que sirve igual con una o con varias copias de la API, y detrás de un proxy toma la IP real del visitante (`ENCABEZADO_IP` o `PROXIES_CONFIABLES`), sin que el visitante pueda inventársela.
- **Peticiones de hasta 1 MiB**, también cuando el cuerpo llega por partes (*chunked*). Máximo 4 cálculos de contraseña a la vez.
- **El refresh token sale por el mismo canal por el que llegó:** un script en la web no puede sacarlo de la cookie `HttpOnly`.
- **El enlace para definir contraseña** lleva el token después de `#`, así que no queda en los logs de ningún servidor.
- **Permisos validados dentro de cada stored procedure** (incluido el hotel): aunque la API tuviera un error, la base no deja pasar la operación.
- **Los stored procedures no corren como superusuario:** su dueño es `horiani_owner`, un rol sin inicio de sesión que solo controla esta base.
- **Nadie más tiene permisos:** el script `080` quita cualquier permiso que no sea de nuestros roles. En Supabase eso cierra su API REST automática, que de otro modo dejaría ejecutar los stored procedures con su llave pública.
- **Encabezados de seguridad:** `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store` en `/auth` y HSTS con HTTPS.
- **64 pruebas automáticas** revisan permisos por rol y por hotel, recursos ajenos, pagos, el borde HTTP (IP real, límites, tamaño), los tokens y la estructura y permisos de la base. Se corren con `uv run pytest`.
- **Pagos:** la reservación solo se confirma con el aviso de la pasarela firmado con HMAC-SHA256; el navegador no puede confirmar un pago.
- **Doble clic y reintentos:** las operaciones de dinero usan `Idempotency-Key`, y la segunda llamada devuelve el resultado de la primera.
- **El puerto de PostgreSQL** solo se publica en `127.0.0.1`.
- **Nada se borra:** usuarios, clientes, empleados, reservaciones y pagos tienen triggers que impiden eliminarlos, y los pagos y montos de reservaciones no se pueden modificar.

---

## 15. Puesta en producción

El servidor de producción todavía no está definido. Lo mínimo que hay que cambiar:

1. En el `.env` del servidor:
   - `ENTORNO=produccion`
   - `CARGAR_DATOS_PRUEBA=false` **antes** de crear la base por primera vez.
   - Contraseñas y `JWT_SECRETO` nuevos, distintos a los de desarrollo.
   - `COOKIE_SEGURA=true` (la API debe estar detrás de HTTPS).
   - `URL_API`, `URL_WEB` y `ORIGENES_CORS` con los dominios reales (`https://`).
   - `PASARELA=ninguna` mientras no haya BAC o VisaNet: la web y el panel funcionan, y el anticipo se cobra en el hotel. Cuando se integre la pasarela real, su nombre y `PASARELA_SECRETO_WEBHOOK`.
   - La IP real del visitante: `ENCABEZADO_IP` si la plataforma tiene un encabezado propio (Cloudflare: `cf-connecting-ip`) y `PROXIES_CONFIABLES` con el número real de proxies. **Compruébelo** con la prueba de la demo (abajo, paso 6): si la API guarda una IP inventada, el límite de peticiones no sirve.
   - **Sin** `OPS_DB_USER` ni `OPS_DB_PASSWORD`: la API no los necesita, y si aparecen avisa en el log.
2. Crear el primer administrador (la base empieza sin usuarios). Se hace **desde su computadora**, con un `.env` que apunte a la base de producción y tenga `OPS_DB_USER` / `OPS_DB_PASSWORD`:
   ```
   cd apps/api
   uv run python -m app.semillas.administrador admin@dominio-del-hotel.com
   ```
   Pide la contraseña (mínimo 12 caracteres) sin mostrarla. Si se corre otra vez, no cambia nada.
3. Arrancar la API sin recarga automática: `uv run fastapi run app/main.py`.
   - Los scripts nuevos de base de datos (`035` en adelante) empiezan con el bloque que cambia a `horiani_owner` ([`db/README.md`, sección 16](db/README.md#16-cómo-agregar-o-cambiar-un-script)), para que lo que creen no quede del superusuario.
   - Puede haber varias copias de la API: el límite de peticiones vive en la base y cada tarea programada tiene un candado para correr una sola vez.

> La API **no arranca** con `ENTORNO=produccion` y `PASARELA=simulada`, a propósito, para que nunca se acepten pagos falsos en producción. Use `PASARELA=ninguna`.

### Demo en la nube: Supabase + FastAPI Cloud

La demo corre con la base en **Supabase** (plan gratuito) y la API en **FastAPI Cloud** (plan Hobby), con datos de prueba. Así se montó, en orden.

```mermaid
flowchart LR
    V["Visitante"] --> CF["Cloudflare"] --> IS["Proxies internos<br/>de FastAPI Cloud"] --> API["API<br/>(FastAPI Cloud)"]
    API -->|"Session pooler, puerto 5432<br/>usuario horiani_app.ref"| SB[("PostgreSQL<br/>(Supabase)")]
    PC["Su computadora"] -.->|"cargar_servidor.sh<br/>y semillas"| SB
```

**1. Crear el proyecto en Supabase**
- Guardar la *Database password* que se genera: es `ADMIN_DB_PASSWORD`.
- Región: la más cercana disponible (la demo quedó en `us-west-2`, Oregón).
- **Desmarcar "Enable Data API"** y no activar el RLS automático. Si ya se creó, apagarlo en **Integrations → Data API**. No usamos la API REST de Supabase, y el script `080` de todos modos quita los permisos de `anon`, `authenticated` y `service_role`.
- En **Connect → Session pooler** está la cadena de conexión: `postgresql://postgres.<ref>:[YOUR-PASSWORD]@<host>:5432/postgres`. El **ref** es lo que va después de `postgres.`, y el **host** lo que va entre `@` y `:5432`.

**2. Llenar `.env.supabase`** (en la raíz; está en `.gitignore`)
```
cp .env.supabase.example .env.supabase
```
- `DB_HOST` es el host del pooler.
- Los usuarios se escriben `<usuario>.<ref>`: `ADMIN_DB_USER=postgres.<ref>`, `API_DB_USER=horiani_app.<ref>`, `OPS_DB_USER=horiani_semillas.<ref>`. Así los pide el pooler de Supabase.
- `API_DB_PASSWORD`, `OPS_DB_PASSWORD` y `CONTRASENA_DATOS_PRUEBA` **nuevos**, distintos a los de desarrollo. Esta última debe ser larga: la demo está en internet y los correos de prueba están en este README.
- Formato estricto: `NOMBRE=valor`, sin espacios alrededor del `=`, sin comillas y sin `<` `>`.

**3. Cargar la base** (desde la raíz)
```
bash db/cargar_servidor.sh .env.supabase
```
Ejecuta los scripts en el mismo orden que Docker. Si la computadora no tiene `psql`, usa el de la imagen `postgres:16` de Docker. Al final debe decir `Scripts aplicados: 31`. Solo funciona con una base vacía.

**4. Contraseñas de los usuarios de prueba** (desde `apps/api`, en una línea)
```
(set -a; source ../../.env.supabase; set +a; uv run python -m app.semillas.usuarios_prueba)
```
Debe decir `90 usuarios de prueba recibieron la contraseña`. Los paréntesis hacen que las variables de Supabase solo valgan para ese comando.

**Comprobación en el SQL Editor de Supabase:**
```sql
SELECT
  (SELECT count(*) FROM version_esquema)                                         AS scripts,
  (SELECT count(*) FROM pg_proc WHERE pronamespace = 'public'::regnamespace
      AND proname LIKE 'sp\_%' AND pg_get_userbyid(proowner) = 'horiani_owner') AS sp_de_horiani_owner,
  (SELECT count(*) FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
      AND has_function_privilege('anon', p.oid, 'EXECUTE'))                       AS funciones_abiertas_a_anon,
  (SELECT count(*) FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace
      AND c.relkind IN ('r','v') AND has_table_privilege('anon', c.oid, 'SELECT')) AS tablas_abiertas_a_anon,
  (SELECT count(*) FROM usuario WHERE contrasena_hash IS NOT NULL)                AS usuarios_con_contrasena;
```
Debe dar **31 · 137 · 0 · 0 · 90**. Los dos ceros confirman que la llave pública de Supabase no puede tocar nada.

**5. Desplegar la API** (desde `apps/api`)
```
uv run fastapi deploy
```
La primera vez abre el navegador para iniciar sesión, pide el team y crea la app. `pyproject.toml` ya trae `[tool.fastapi] entrypoint = "app.main:app"`, y `.fastapicloudignore` evita subir `.venv`, `tests` y `.env`. El primer despliegue falla porque faltan las variables, y eso es normal.

Variables en el dashboard de FastAPI Cloud (**Environment Variables**):

| Variable | Valor | |
|---|---|---|
| `API_DB_PASSWORD` | El de `.env.supabase` | **Secret** |
| `JWT_SECRETO` | Nuevo | **Secret** |
| `PASARELA_SECRETO_WEBHOOK` | Nuevo | **Secret** |
| `ENTORNO` | `pruebas` | `/docs` visible y pasarela simulada |
| `DB_HOST` | El host del pooler | |
| `POSTGRES_PORT` / `POSTGRES_DB` | `5432` / `postgres` | |
| `API_DB_USER` | `horiani_app.<ref>` | |
| `DB_POOL_MIN` / `DB_POOL_MAX` | `1` / `5` | El pooler tiene pocas conexiones |
| `COOKIE_SEGURA` | `true` | |
| `URL_API` | `https://<app>.fastapicloud.dev` | |
| `URL_WEB`, `ORIGENES_CORS` | Por ahora, los de `localhost` | Cambian cuando se despliegue la web |
| `PASARELA` | `simulada` | |
| `ENCABEZADO_IP` | `cf-connecting-ip` | La entrada de FastAPI Cloud es Cloudflare |
| `PROXIES_CONFIABLES` | `4` | Respaldo: Cloudflare + 3 proxies internos |
| `TAREAS_ACTIVAS` | `true` | |
| `CARGAR_DATOS_PRUEBA` | `false` | Los datos ya están cargados |

**No** van en la nube: `OPS_DB_*`, `ADMIN_DB_*` ni `CONTRASENA_DATOS_PRUEBA`.

**6. Comprobar**
1. `https://<app>.fastapicloud.dev/health` → `{"estado": "ok"}`. La primera petición tarda si la app estaba dormida.
2. `/docs` → iniciar sesión con `admin@horiani.test` y la `CONTRASENA_DATOS_PRUEBA` de `.env.supabase`.
3. **La IP no se puede inventar.** Desde la raíz, en una línea:
   ```
   (set -a; source .env.supabase; set +a; curl -s -o /dev/null -w "%{http_code}\n" -X POST https://<app>.fastapicloud.dev/api/v1/auth/iniciar-sesion -H "Content-Type: application/json" -H "X-Forwarded-For: 1.2.3.4" -d "{\"correo\":\"admin@horiani.test\",\"contrasena\":\"$CONTRASENA_DATOS_PRUEBA\"}")
   ```
   Después, en Supabase: `SELECT direccion_ip FROM token_refresco ORDER BY creado_en DESC LIMIT 1;`. Debe salir **su IP pública** (`curl -s https://ifconfig.me`), nunca `1.2.3.4`.

> **Cómo se averiguó la configuración de la IP:** el `X-Forwarded-For` llega como `<lo que mande el visitante>, <IP real>, <Cloudflare>, <proxy Istio>, <proxy interno>`. FastAPI Cloud arranca la API confiando en ese encabezado y toma el **primer** valor, que el visitante puede inventar. Por eso no basta con `PROXIES_CONFIABLES=0`: con `1` o `2` sale una IP interna `10.130.x.x`. Cloudflare pone la IP real en `cf-connecting-ip` y rechaza (403, *error code: 1000*) cualquier petición que intente mandar ese encabezado.

**Apagar la demo cuando no se use:** en Supabase, **Project Settings → General → Pause project**. Sin base, la API no arranca y nadie puede usarla. Para volver: **Resume project** en el Dashboard. El plan gratuito pausa solo un proyecto tras 7 días sin actividad, y un proyecto pausado se puede restaurar durante 1 año. La API en FastAPI Cloud baja sola a cero copias cuando no recibe tráfico, pero cualquiera que entre a la dirección la despierta.

---

## 16. Convenciones de trabajo

### Commits

Mensajes en español con prefijo:

| Prefijo | Uso | Ejemplo |
|---|---|---|
| `TAREA:` | Funcionalidad nueva | `TAREA: se agregó el módulo de reportes` |
| `FIX:` | Corrección | `FIX: se arregló la ruta de procedimientos almacenados` |

### Base de datos

- Nombres en minúsculas con guion bajo; tablas en singular; llave primaria `id_<tabla>`.
- Stored procedures `sp_<modulo>_<accion>`; parámetros `p_`, variables `v_`.
- Dinero en `DECIMAL(10,2)`; fechas y horas en `TIMESTAMPTZ`.
- Un cambio de estructura en producción = un script nuevo numerado que empieza cambiando al rol `horiani_owner`; nunca editar uno ya aplicado. Ver [`db/README.md`](db/README.md#16-cómo-agregar-o-cambiar-un-script).

### API

- Un módulo por carpeta, con las capas `rutas → controladores → servicios → repositorios` y `esquemas`. Ver [`apps/api/README.md`](apps/api/README.md#13-cómo-agregar-un-módulo-nuevo).
- Antes de cada commit: `uv run ruff check app tests` sin errores y `uv run pytest` con todas las pruebas pasando.

### Código

- Idioma del dominio en español (nombres de tablas, campos, rutas y mensajes al usuario).
- Montos en quetzales (`Q`), fechas en hora de Guatemala.

---

## 17. Pendientes con el cliente

| Pendiente | Impacto | Mientras tanto |
|---|---|---|
| Política de cancelación y de no presentación | Cuánto se reembolsa | El personal decide el reembolso en cada caso |
| Pasarela de pago: BAC o VisaNet | Pagos en línea reales | Desarrollo: pasarela simulada. Producción: `PASARELA=ninguna` (anticipo en el hotel) |
| Servicio de correo | Enviar "definir contraseña" y "olvidé mi contraseña" | El personal genera el enlace desde el panel y lo comparte |
| Servidor de producción | Dónde se publica el sistema | Todo es configurable por `.env` |
| Nombres y direcciones de las sedes 2, 3 y 4 | Datos de los hoteles | "Hotel Horiani Sede N", "Dirección por definir" |
| Precios reales por hotel | Tarifas | Q85 / Q150 / Q300 de prueba |

Ninguno requiere cambiar la estructura de la base de datos: todos se configuran con datos o con un adaptador nuevo en la API.

### Pendientes técnicos de la auditoría

| Pendiente | Por qué quedó | Mitigación actual |
|---|---|---|
| El registro dice "Ya existe una cuenta con ese correo" (se puede saber si un correo está registrado) | Ocultarlo exige verificar el correo, y no hay servicio de correo | Máximo 5 registros por hora por IP |
| Bloqueo de cuenta usado como ataque (H-02: 5 intentos dejan fuera al dueño 15 minutos) | Cambiarlo por retraso progresivo o CAPTCHA requiere el frontend | Límite por IP y por correo |
| Política de contraseñas (lista de contraseñas comunes, obligar a cambiar la temporal de los empleados) | Requiere cambios en el frontend y en el flujo de empleados | Mínimo 8 caracteres (12 para el administrador semilla) |
| Recuperación de contraseña por autoservicio | Requiere servicio de correo | El personal genera un enlace de un solo uso |
| Más pruebas (H-07): cupones, reembolsos, inventario, lavandería, limpieza, concurrencia | Se agregan módulo por módulo junto con la web | 64 pruebas de seguridad, reservaciones y estructura |
| Access token vigente 15 min después de cerrar sesión (H-10) | Ventana corta y aceptada | La desactivación de un usuario sí es inmediata |
| Ronda 2 de la auditoría del 1 dic: H-13 (dos anticipos pendientes), H-17 (asignar limpieza), H-18, H-19 (nombres de archivos), H-20 y H-28 (rendimiento), H-22, H-25 a H-27, H-30 | Mejoras sin riesgo inmediato | — |

### Decisiones pendientes del cliente (auditoría del 1 dic)

| Tema | Pregunta |
|---|---|
| H-06 | ¿Qué cambios manuales de estado de habitación se permiten (por ejemplo, no sacar de "ocupada" sin check-out)? |
| H-08 | ¿El registro puede seguir diciendo que el correo ya existe? |
| H-12 | ¿Se puede desactivar un hotel o bajar la capacidad de un tipo con reservaciones vigentes? |
| H-23 | ¿Recepción puede ver a los clientes de los 4 hoteles y generar el enlace de contraseña por ellos? |
| H-31 | Cupones: ¿la vigencia se mide el día que se reserva o en las fechas de la estancia? Reembolso: ¿las horas se cuentan desde la medianoche o desde la hora de check-in? |

---

## 18. Problemas comunes

### Instalación (Windows)

| Síntoma | Causa | Solución |
|---|---|---|
| `git`, `docker`, `uv`, `node` o `pnpm` *no se reconoce como nombre de un cmdlet* | La terminal se abrió antes de instalar el programa | Cierre **todas** las terminales (también Visual Studio Code) y abra una nueva. Si sigue, reinicie la computadora |
| Docker Desktop: *WSL 2 installation is incomplete* o *WSL needs updating* | Falta o está desactualizado WSL | En PowerShell **como administrador**: `wsl --install` (o `wsl --update`), y reinicie |
| Docker Desktop: *Virtualization support not detected* | La virtualización está apagada en la BIOS | Entre a la BIOS (normalmente F2, F10 o Supr al encender), active *Intel VT-x* o *AMD-V / SVM* y guarde |
| `pnpm : No se puede cargar el archivo … la ejecución de scripts está deshabilitada` | Política de PowerShell | En PowerShell: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, responda `S` y abra una terminal nueva |
| `error during connect` o `cannot connect to the Docker daemon` | Docker Desktop está cerrado | Ábralo y espere a que diga *Engine running* |

### Base de datos

| Síntoma | Causa | Solución |
|---|---|---|
| `Falta POSTGRES_USER en .env` (u otra variable) | No existe el `.env` o le falta una variable | Revise el [paso 6](#paso-6-crear-el-archivo-env). El `.env` va en la **raíz**, no en `apps/api` |
| `port is already allocated` o `address already in use` | Otro PostgreSQL usa el puerto 5432 | Cambie `POSTGRES_PORT=5433` en el `.env` y repita `docker compose up -d` |
| En los logs: `password authentication failed for user …` o `role "…" does not exist`; el contenedor no queda `healthy` | En Windows, Git descargó los scripts `.sh` con finales de línea de Windows (CRLF) y fallaron | El `.gitattributes` lo evita en descargas nuevas. Si ya pasó: `git rm -r --cached db/scripts`, luego `git reset --hard`, y después `docker compose down -v` y `docker compose up -d` |
| Cambié un script o el `.env` y no se refleja | Los scripts y las variables de la base solo se aplican con la base vacía | `docker compose down -v && docker compose up -d` (borra los datos) |
| La base no tiene datos | `CARGAR_DATOS_PRUEBA` no estaba en `true` al crear la base | Póngalo en `true` y recree la base |
| `version_esquema` da 30 en lugar de 31 | No se cargaron los datos de prueba | Igual que la fila anterior |
| `permission denied for table …` conectado como `API_DB_USER` | Es lo esperado: ese usuario solo ejecuta stored procedures | Use el `sp_` correspondiente, o conéctese con `POSTGRES_USER` |

### API

| Síntoma | Causa | Solución |
|---|---|---|
| `Field required` para `api_db_user`, `api_db_password` o `jwt_secreto` | Falta la variable en el `.env` o el `.env` no está en la raíz | Complételo (paso 6). La API busca el `.env` en la raíz del repositorio |
| `JWT_SECRETO debe tener al menos 32 caracteres` | Secreto muy corto | Genere uno nuevo con el comando del paso 6.2 |
| `connection refused` o `/health` responde 503 `sin_base_de_datos` | La base no está encendida, o el puerto no coincide | `docker compose ps` debe decir `healthy`. Revise que `POSTGRES_PORT` sea el mismo para Docker y la API |
| `password authentication failed for user "horiani_app"` al arrancar la API | `API_DB_PASSWORD` cambió después de crear la base | Vuelva a la contraseña original o recree la base con `down -v` |
| `ModuleNotFoundError: No module named 'app…'` | La API se corrió desde otra carpeta | Ejecute `uv run fastapi dev app/main.py` **desde `apps/api`** |
| `No module named 'fastapi'` u otra librería | No se instalaron las dependencias | `uv sync` en `apps/api` |
| `address already in use` en el puerto 8000 | Ya hay una API corriendo (quizás en otra terminal) | Ciérrela con `Ctrl + C`, o use otro puerto: `uv run fastapi dev app/main.py --port 8001` |
| Iniciar sesión con `admin@horiani.test` da **401** | Los usuarios de prueba no tienen contraseña: `CONTRASENA_DATOS_PRUEBA` está vacía o tiene menos de 8 caracteres, faltan `OPS_DB_USER` / `OPS_DB_PASSWORD`, o `ENTORNO=produccion` | Corríjalo y reinicie la API. Al arrancar debe salir `Contraseña de prueba definida para … usuarios` |
| Iniciar sesión da **423** | 5 intentos fallidos seguidos (solo se avisa cuando la contraseña es correcta) | Espere 15 minutos |
| Cualquier ruta responde **429** `demasiadas_solicitudes` | Se pasó el límite de peticiones | Espere los segundos que indica el encabezado `Retry-After`, o reinicie la API (el contador vive en memoria) |
| `ORIGENES_CORS no puede ser '*'` al arrancar | Se configuró `*` | Ponga las direcciones exactas, separadas por coma |
| `Fuera de desarrollo PASARELA_SECRETO_WEBHOOK es obligatorio` | `ENTORNO=pruebas` o `produccion` sin secreto | Genere uno con el comando del paso 6.2, o use `PASARELA=ninguna` |
| `uv run pytest` falla en casi todo con `PoolTimeout` | La base no está encendida | `docker compose up -d` y repita |
| `uv run pytest` da **401** en casi todas las pruebas | Faltan `OPS_DB_USER` / `OPS_DB_PASSWORD` en el `.env`, o se agregaron después de crear la base | Agréguelos y recree la base (`docker compose down -v` y `up -d`) |
| `Faltan OPS_DB_USER y OPS_DB_PASSWORD en el .env` al crear el administrador | El comando de semillas usa su propio usuario, no el de la API | Agréguelos al `.env` |
| `permission denied for function sp_seguridad_crear_administrador_semilla` | Se intentó con el usuario de la API | Es lo esperado: use el comando de semillas, que se conecta con `OPS_DB_USER` |
| `/docs` responde 404 | `ENTORNO=produccion` oculta la documentación | Use `ENTORNO=desarrollo` en su computadora |
| `La pasarela simulada no se permite en producción` | `ENTORNO=produccion` con `PASARELA=simulada` | Ver [sección 15](#15-puesta-en-producción) |

### Despliegue (Supabase y FastAPI Cloud)

| Síntoma | Causa | Solución |
|---|---|---|
| `.env.supabase: línea 1: DB_HOST: orden no encontrada` | Espacios alrededor del `=` o finales de línea de Windows | `NOMBRE=valor` sin espacios. Para revisar: `head -n 1 .env.supabase \| cat -A` (debe terminar en `$`, no en `^M$`; si sale `^M`: `sed -i 's/\r$//' .env.supabase`) |
| `cargar_servidor.sh` termina con `Scripts aplicados: 30` y no hay usuarios de prueba | `CARGAR_DATOS_PRUEBA` no era exactamente `true` | Corregirlo y cargar solo los datos, desde la raíz y en una línea: `(set -a; source .env.supabase; set +a; docker run --rm -v "$PWD/db/scripts:/scripts:ro" -e PGHOST="$DB_HOST" -e PGPORT="$POSTGRES_PORT" -e PGPASSWORD="$ADMIN_DB_PASSWORD" -e PGSSLMODE=require postgres:16 psql -U "$ADMIN_DB_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -q -f /scripts/semilla/datos_prueba.sql)`. Luego, el paso 4 |
| `La base ya tiene version_esquema` | `cargar_servidor.sh` ya se corrió en esa base | Es a propósito, para no aplicar dos veces. Para empezar de cero, crear un proyecto nuevo en Supabase |
| La API en la nube no arranca: `(ECIRCUITBREAKER) too many authentication failures` | `API_DB_USER` o `API_DB_PASSWORD` de FastAPI Cloud no coinciden con el rol en Supabase; el pooler bloquea tras varios intentos fallidos | Esperar 10-15 minutos. Probar desde la computadora con `psql -U horiani_app.<ref>`. Si la contraseña no es la del archivo: `ALTER ROLE horiani_app WITH PASSWORD '…';` en Supabase. Volver a crear el secreto en FastAPI Cloud, sin espacios ni comillas |
| `PoolTimeout` en los logs de FastAPI Cloud | La base está pausada o el host no es el del Session pooler | Reanudar el proyecto en Supabase; revisar `DB_HOST` y `POSTGRES_PORT=5432` |
| `token_refresco.direccion_ip` guarda `1.2.3.4` o una IP `10.130.x.x` | Falta `ENCABEZADO_IP=cf-connecting-ip` o `PROXIES_CONFIABLES` tiene otro número | Ver la tabla de variables del paso 5 y repetir la prueba del paso 6.3 |
| `403` con `error code: 1000` al mandar `CF-Connecting-IP` | Cloudflare no deja falsificar ese encabezado | Es lo esperado |

### Frontend

| Síntoma | Causa | Solución |
|---|---|---|
| `pnpm dev` falla en la línea `[API]` | La base está apagada o falta `uv sync` | Levante la base (paso 7) e instale la API (paso 8) |
| El navegador muestra un error de **CORS** al llamar a la API | La dirección de la web no está en `ORIGENES_CORS` | Agréguela en el `.env` y reinicie la API |