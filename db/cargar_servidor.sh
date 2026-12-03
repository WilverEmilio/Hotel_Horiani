#!/usr/bin/env bash
# =============================================================================
# db/cargar_servidor.sh
# Crea la base en un PostgreSQL que NO es el de Docker (Supabase, por ejemplo):
# ejecuta los scripts de db/scripts en el mismo orden que Docker, con las mismas
# variables, y se detiene en el primer error.
#
# Uso, desde la raíz del repositorio:
#     bash db/cargar_servidor.sh .env.supabase
#
# El archivo de variables (por defecto .env.supabase) necesita:
#   DB_HOST, POSTGRES_PORT, POSTGRES_DB      dónde está la base
#   ADMIN_DB_USER, ADMIN_DB_PASSWORD         usuario administrador del servidor
#                                            (en Supabase: postgres.<ref> y la
#                                            contraseña del proyecto)
#   API_DB_USER, API_DB_PASSWORD             usuario de la API
#   OPS_DB_USER, OPS_DB_PASSWORD             usuario de semillas
#   CARGAR_DATOS_PRUEBA                      true = carga los datos de prueba
#
# En Supabase los usuarios se escriben como <usuario>.<ref> (así los pide el
# pooler); este script quita el ".<ref>" al crear los roles.
#
# Si la computadora no tiene psql, se usa el de la imagen postgres:16 de Docker.
# Solo funciona con una base vacía: si ya existe version_esquema, se detiene.
# =============================================================================
set -euo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ARCHIVO="${1:-.env.supabase}"

# Dentro de Docker (segunda vuelta) las variables ya vienen puestas.
if [ -z "${_CARGAR_EN_DOCKER:-}" ]; then
    if [ ! -f "$ARCHIVO" ]; then
        echo "No existe $ARCHIVO. Cópielo de .env.supabase.example y complételo." >&2
        exit 1
    fi
    set -a
    # shellcheck disable=SC1090
    source "$ARCHIVO"
    set +a
fi

for v in DB_HOST POSTGRES_PORT POSTGRES_DB ADMIN_DB_USER ADMIN_DB_PASSWORD API_DB_USER API_DB_PASSWORD; do
    if [ -z "${!v:-}" ]; then
        echo "Falta $v en $ARCHIVO" >&2
        exit 1
    fi
done

if ! command -v psql >/dev/null 2>&1 && [ -z "${_CARGAR_EN_DOCKER:-}" ]; then
    echo "psql no está instalado: se usa el de la imagen postgres:16 de Docker"
    exec docker run --rm -i -v "$RAIZ/db:/db:ro" \
        -e _CARGAR_EN_DOCKER=1 \
        -e DB_HOST -e POSTGRES_PORT -e POSTGRES_DB -e ADMIN_DB_USER -e ADMIN_DB_PASSWORD \
        -e API_DB_USER -e API_DB_PASSWORD -e OPS_DB_USER -e OPS_DB_PASSWORD -e CARGAR_DATOS_PRUEBA \
        postgres:16 bash /db/cargar_servidor.sh
fi

DIR_SCRIPTS="$RAIZ/db/scripts"
[ -n "${_CARGAR_EN_DOCKER:-}" ] && DIR_SCRIPTS="/db/scripts"

# Conexión: psql y los .sh leen estas variables.
export PGHOST="$DB_HOST" PGPORT="$POSTGRES_PORT" PGPASSWORD="$ADMIN_DB_PASSWORD" PGSSLMODE="${PGSSLMODE:-require}"
export POSTGRES_USER="$ADMIN_DB_USER" POSTGRES_DB
export SEMILLA_DIR="$DIR_SCRIPTS" CARGAR_DATOS_PRUEBA="${CARGAR_DATOS_PRUEBA:-false}"
# Nombre del rol sin el ".<ref>" del pooler de Supabase.
export API_DB_USER="${API_DB_USER%%.*}" OPS_DB_USER="${OPS_DB_USER:-}"
OPS_DB_USER="${OPS_DB_USER%%.*}"
export OPS_DB_PASSWORD="${OPS_DB_PASSWORD:-}"

echo "Conectando a $PGHOST:$PGPORT/$POSTGRES_DB como $POSTGRES_USER ..."
if [ "$(psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "SELECT to_regclass('public.version_esquema') IS NOT NULL")" = "t" ]; then
    echo "La base ya tiene version_esquema: ya se cargó antes. No se toca nada." >&2
    exit 1
fi

for f in $(ls "$DIR_SCRIPTS" | grep -E '^[0-9]{3}_.*\.(sql|sh)$' | sort); do
    echo "==> $f"
    case "$f" in
        *.sql) psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -q -f "$DIR_SCRIPTS/$f" ;;
        *.sh)  bash "$DIR_SCRIPTS/$f" ;;
    esac
done

echo
echo "Listo. Scripts aplicados:"
psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "SELECT count(*) FROM version_esquema"