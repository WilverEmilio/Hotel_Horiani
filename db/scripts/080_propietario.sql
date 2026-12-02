-- =============================================================================
-- 080_propietario.sql
-- Las tablas, vistas, tipos y stored procedures pasan a ser de horiani_owner:
-- un rol SIN inicio de sesión y SIN superusuario (auditoría M-07 / S-08).
--
-- Los stored procedures son SECURITY DEFINER: se ejecutan con los permisos de su
-- dueño. Antes el dueño era POSTGRES_USER, que en Docker es superusuario; si algún
-- día un stored procedure tuviera un error, correría con poder total sobre el
-- servidor. Ahora corre como horiani_owner, que solo es dueño de esta base.
--
-- Va después de todos los scripts de estructura (001-019) y de stored procedures
-- (020-039). Todo script nuevo (035 en adelante) debe empezar con el bloque que
-- cambia a horiani_owner si ya existe (ver db/README.md, sección 16):
--   - En una base ya creada (producción) el rol existe: lo creado queda a su nombre.
--   - En una base nueva (docker compose down -v) todavía no existe, porque 080 corre
--     después; el script corre como POSTGRES_USER y este 080 lo corrige al final.
--
-- Antes de cambiar el dueño, se quitan los permisos que no son nuestros (paso 1).
-- Hace falta en Supabase: ahí, todo lo que se crea en public queda abierto a los
-- roles anon, authenticated y service_role de su API REST automática, y la llave
-- anon es pública. Sin esta limpieza, cualquiera podría llamar nuestros stored
-- procedures por esa API con el p_id_usuario_actor que quisiera. En Docker no hay
-- nada que quitar y el paso no hace nada.
-- =============================================================================

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'horiani_owner') THEN
        CREATE ROLE horiani_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
    END IF;
END;
$$;

DO $$
BEGIN
    IF NOT (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) THEN
        EXECUTE format('GRANT horiani_owner TO %I', current_user);
    END IF;
END;
$$;

DO $$
DECLARE
    v_nuestros OID[] := ARRAY(SELECT oid FROM pg_roles
                               WHERE rolname IN ('horiani_owner', 'horiani_api', 'horiani_ops'));
    v          RECORD;
BEGIN
    FOR v IN
        SELECT DISTINCT p.oid::regprocedure::text AS nombre,
               CASE p.prokind WHEN 'p' THEN 'PROCEDURE' ELSE 'FUNCTION' END AS clase,
               a.grantee
          FROM pg_proc p
          JOIN pg_namespace n ON n.oid = p.pronamespace
          CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
         WHERE n.nspname IN ('public', 'interno')
           AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
           AND a.grantee <> p.proowner
           AND a.grantee <> ALL (v_nuestros)
    LOOP
        EXECUTE format('REVOKE ALL ON %s %s FROM %s', v.clase, v.nombre,
                       CASE WHEN v.grantee = 0 THEN 'PUBLIC' ELSE quote_ident(pg_get_userbyid(v.grantee)) END);
    END LOOP;

    FOR v IN
        SELECT DISTINCT format('%I.%I', n.nspname, c.relname) AS nombre,
               CASE c.relkind WHEN 'S' THEN 'SEQUENCE' ELSE 'TABLE' END AS clase,
               a.grantee
          FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
          CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,
                acldefault(CASE WHEN c.relkind = 'S' THEN 's' ELSE 'r' END::"char", c.relowner))) a
         WHERE n.nspname IN ('public', 'interno')
           AND c.relkind IN ('r', 'p', 'v', 'S')
           AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = c.oid AND d.deptype = 'e')
           AND a.grantee <> c.relowner
           AND a.grantee <> ALL (v_nuestros)
    LOOP
        EXECUTE format('REVOKE ALL ON %s %s FROM %s', v.clase, v.nombre,
                       CASE WHEN v.grantee = 0 THEN 'PUBLIC' ELSE quote_ident(pg_get_userbyid(v.grantee)) END);
    END LOOP;
END;
$$;

DO $$
DECLARE
    v_rol TEXT;
BEGIN
    FOREACH v_rol IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = v_rol) THEN
            EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM %I', v_rol);
            EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM %I', v_rol);
            EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM %I', v_rol);
        END IF;
    END LOOP;
END;
$$;

ALTER SCHEMA interno OWNER TO horiani_owner;
GRANT USAGE, CREATE ON SCHEMA public TO horiani_owner;

DO $$
DECLARE
    v_objeto RECORD;
BEGIN
    FOR v_objeto IN
        SELECT format('%I.%I', n.nspname, c.relname) AS nombre
          FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname IN ('public', 'interno')
           AND c.relkind IN ('r', 'p', 'v')
           AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = c.oid AND d.deptype = 'e')
    LOOP
        EXECUTE format('ALTER TABLE %s OWNER TO horiani_owner', v_objeto.nombre);
    END LOOP;

    FOR v_objeto IN
        SELECT t.oid::regtype::text AS nombre
          FROM pg_type t
          JOIN pg_namespace n ON n.oid = t.typnamespace
          LEFT JOIN pg_class c ON c.oid = t.typrelid
         WHERE n.nspname IN ('public', 'interno')
           AND (t.typtype IN ('e', 'd') OR (t.typtype = 'c' AND c.relkind = 'c'))
           AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = t.oid AND d.deptype = 'e')
    LOOP
        EXECUTE format('ALTER TYPE %s OWNER TO horiani_owner', v_objeto.nombre);
    END LOOP;

    FOR v_objeto IN
        SELECT p.oid::regprocedure::text AS nombre,
               CASE p.prokind WHEN 'p' THEN 'PROCEDURE' ELSE 'FUNCTION' END AS clase
          FROM pg_proc p
          JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname IN ('public', 'interno')
           AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
    LOOP
        EXECUTE format('ALTER %s %s OWNER TO horiani_owner', v_objeto.clase, v_objeto.nombre);
    END LOOP;
END;
$$;

INSERT INTO version_esquema (script) VALUES ('080_propietario.sql');