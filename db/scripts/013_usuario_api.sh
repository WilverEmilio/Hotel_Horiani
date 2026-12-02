#!/usr/bin/env bash
# =============================================================================
# 013_usuario_api.sh
# Crea los usuarios con los que se conectan la API y los comandos de semillas,
# con las contraseñas del .env. Es un .sh y no un .sql para que las contraseñas
# nunca queden escritas en el repo.
#   - API_DB_USER (obligatorio): miembro de horiani_api. Solo ejecuta los SP de la API.
#   - OPS_DB_USER (opcional): miembro de horiani_ops. Solo ejecuta los 2 SP de
#     aprovisionamiento (auditoría H-04). Sin él, los usuarios de prueba quedan sin
#     contraseña y no se puede crear el administrador semilla.
# Docker lo ejecuta después de 012_permisos.sql. Fuera de Docker:
#   POSTGRES_USER=... POSTGRES_DB=... API_DB_USER=... API_DB_PASSWORD=... \
#   OPS_DB_USER=... OPS_DB_PASSWORD=... bash 013_usuario_api.sh
# =============================================================================

if [ -z "${API_DB_USER:-}" ] || [ -z "${API_DB_PASSWORD:-}" ]; then
    echo "013_usuario_api.sh: faltan API_DB_USER o API_DB_PASSWORD" >&2
    exit 1
fi
if [ -n "${OPS_DB_USER:-}" ] && [ -z "${OPS_DB_PASSWORD:-}" ]; then
    echo "013_usuario_api.sh: OPS_DB_USER necesita OPS_DB_PASSWORD" >&2
    exit 1
fi
if [ -n "${OPS_DB_USER:-}" ] && [ "${OPS_DB_USER}" = "${API_DB_USER}" ]; then
    echo "013_usuario_api.sh: OPS_DB_USER no puede ser el mismo usuario que API_DB_USER" >&2
    exit 1
fi

psql -v ON_ERROR_STOP=1 \
     --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
     -v usuario="$API_DB_USER" -v clave="$API_DB_PASSWORD" \
     -v usuario_ops="${OPS_DB_USER:-}" -v clave_ops="${OPS_DB_PASSWORD:-}" <<'SQL'
-- Hereda de horiani_api: sin acceso a tablas, solo EXECUTE sobre stored procedures.
SELECT format('CREATE ROLE %I LOGIN PASSWORD %L IN ROLE horiani_api', :'usuario', :'clave')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'usuario') \gexec

SELECT format('GRANT CONNECT ON DATABASE %I TO %I', current_database(), :'usuario') \gexec

-- Hereda de horiani_ops: solo los 2 SP de aprovisionamiento.
SELECT format('CREATE ROLE %I LOGIN PASSWORD %L IN ROLE horiani_ops', :'usuario_ops', :'clave_ops')
WHERE :'usuario_ops' <> '' AND NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'usuario_ops') \gexec

SELECT format('GRANT CONNECT ON DATABASE %I TO %I', current_database(), :'usuario_ops')
WHERE :'usuario_ops' <> '' \gexec

INSERT INTO version_esquema (script) VALUES ('013_usuario_api.sh') ON CONFLICT DO NOTHING;
SQL