-- =============================================================================
-- 016_privacidad.sql
-- Privacidad y consentimiento de los clientes (paso 6F).
--
--   1. Solo los datos necesarios: el documento (DPI o pasaporte) deja de pedirse al
--      crear la cuenta en la web. Se registra en recepción y es obligatorio para el
--      check-in (sp_reservaciones_hacer_checkin, en 036_sp_privacidad.sql).
--   2. Registro de consentimientos (tabla consentimiento): quién aceptó qué
--      documento, en qué versión y cuándo. Es de solo inserción: retirar un permiso
--      es una fila nueva con otorgado = false, así queda la historia completa.
--      No se guarda la IP: basta con el usuario, la versión y la fecha.
--   3. Permiso de marketing aparte (cliente.acepta_marketing, desmarcado por defecto)
--      y una llave para darse de baja con un clic desde el correo (cliente.token_baja).
--   4. Borrar los datos: la cuenta se anonimiza (cliente.anonimizado_en). Las
--      reservaciones y los pagos se conservan para la contabilidad, sin datos personales.
--      La bitácora es de solo inserción, pero guarda copias del cliente; su trigger
--      ahora permite UNA excepción: reemplazar esas copias al anonimizar.
-- =============================================================================
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'horiani_owner')
       AND has_schema_privilege('horiani_owner', 'public', 'CREATE') THEN
        SET ROLE horiani_owner;
    END IF;
END;
$$;

ALTER TABLE cliente
    ALTER COLUMN tipo_documento DROP NOT NULL,
    ALTER COLUMN numero_documento DROP NOT NULL,
    ADD COLUMN acepta_marketing  BOOLEAN      NOT NULL DEFAULT FALSE,
    ADD COLUMN token_baja        UUID         NOT NULL DEFAULT gen_random_uuid(),
    ADD COLUMN anonimizado_en    TIMESTAMPTZ,
    ADD CONSTRAINT uq_cliente_token_baja UNIQUE (token_baja),
    ADD CONSTRAINT ck_cliente_documento_completo CHECK ((tipo_documento IS NULL) = (numero_documento IS NULL)),
    ADD CONSTRAINT ck_cliente_anonimizado CHECK (anonimizado_en IS NULL OR (NOT activo AND numero_documento IS NULL
                                                                           AND NOT acepta_marketing));

CREATE TABLE consentimiento (
    id_consentimiento  BIGINT GENERATED ALWAYS AS IDENTITY,
    id_usuario         BIGINT       NOT NULL,
    tipo               VARCHAR(12)  NOT NULL,
    version            VARCHAR(20),
    otorgado           BOOLEAN      NOT NULL,
    origen             VARCHAR(12)  NOT NULL,
    creado_en          TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT pk_consentimiento PRIMARY KEY (id_consentimiento),
    CONSTRAINT fk_consentimiento_usuario FOREIGN KEY (id_usuario) REFERENCES usuario (id_usuario),
    CONSTRAINT ck_consentimiento_tipo CHECK (tipo IN ('terminos', 'privacidad', 'marketing')),
    CONSTRAINT ck_consentimiento_origen CHECK (origen IN ('registro', 'perfil', 'enlace_baja', 'eliminacion')),
    CONSTRAINT ck_consentimiento_version CHECK (tipo = 'marketing' OR (otorgado AND version IS NOT NULL)),
    CONSTRAINT ck_consentimiento_version_formato CHECK (version IS NULL OR version ~ '^[0-9A-Za-z.\-]{1,20}$')
);

CREATE TRIGGER tr_consentimiento_inmutable
    BEFORE UPDATE OR DELETE ON consentimiento
    FOR EACH ROW EXECUTE FUNCTION tg_comun_bloquear_cambios();

CREATE TRIGGER tr_consentimiento_sin_truncate
    BEFORE TRUNCATE ON consentimiento
    FOR EACH STATEMENT EXECUTE FUNCTION tg_comun_bloquear_cambios();

CREATE INDEX ix_consentimiento_usuario ON consentimiento (id_usuario, tipo, creado_en DESC);

CREATE OR REPLACE FUNCTION tg_bitacora_inmutable()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF TG_OP = 'UPDATE'
       AND OLD.entidad = 'cliente'
       AND OLD.id_registro = current_setting('horiani.anonimizar_cliente', true)
       AND NEW.id_bitacora = OLD.id_bitacora
       AND NEW.id_usuario IS NOT DISTINCT FROM OLD.id_usuario
       AND NEW.id_hotel IS NOT DISTINCT FROM OLD.id_hotel
       AND NEW.modulo = OLD.modulo
       AND NEW.entidad = OLD.entidad
       AND NEW.id_registro = OLD.id_registro
       AND NEW.accion = OLD.accion
       AND NEW.direccion_ip IS NOT DISTINCT FROM OLD.direccion_ip
       AND NEW.creado_en = OLD.creado_en THEN
        RETURN NEW;
    END IF;
    RAISE EXCEPTION 'La tabla % es de solo inserción: no se permite %', TG_TABLE_NAME, TG_OP
        USING ERRCODE = 'restrict_violation';
END;
$$;

REVOKE ALL ON FUNCTION tg_bitacora_inmutable() FROM PUBLIC;

DROP TRIGGER tr_bitacora_inmutable ON bitacora;

CREATE TRIGGER tr_bitacora_inmutable
    BEFORE UPDATE OR DELETE ON bitacora
    FOR EACH ROW EXECUTE FUNCTION tg_bitacora_inmutable();

INSERT INTO version_esquema (script) VALUES ('016_privacidad.sql');

RESET ROLE;