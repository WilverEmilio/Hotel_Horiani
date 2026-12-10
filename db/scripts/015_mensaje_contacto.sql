-- =============================================================================
-- 015_mensaje_contacto.sql
-- Mensajes del formulario de contacto de la página web (RN-13).
--
-- Reglas:
--   - Cualquier persona escribe sin cuenta, eligiendo uno de los hoteles.
--   - No se guarda la IP: los límites de envío usan el contador limite_peticion.
--   - Estados: nuevo → leido → respondido, y archivado. La respuesta se da fuera
--     del sistema (correo o WhatsApp); el empleado solo marca el estado.
--   - Lo leen el administrador (todos los hoteles) y el oficinista (sus hoteles),
--     con el permiso CONTACTO_GESTIONAR.
--   - Los mensajes de más de 6 meses se borran con sp_contacto_depurar (job diario).
-- =============================================================================
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'horiani_owner')
       AND has_schema_privilege('horiani_owner', 'public', 'CREATE') THEN
        SET ROLE horiani_owner;
    END IF;
END;
$$;

CREATE TABLE mensaje_contacto (
    id_mensaje_contacto  BIGINT GENERATED ALWAYS AS IDENTITY,
    id_hotel             BIGINT        NOT NULL,
    nombre               VARCHAR(100)  NOT NULL,
    correo               CITEXT        NOT NULL,
    telefono             VARCHAR(20),
    asunto               VARCHAR(15)   NOT NULL,
    mensaje              TEXT          NOT NULL,
    estado               VARCHAR(12)   NOT NULL DEFAULT 'nuevo',
    atendido_por         BIGINT,
    creado_en            TIMESTAMPTZ   NOT NULL DEFAULT now(),
    actualizado_en       TIMESTAMPTZ   NOT NULL DEFAULT now(),
    CONSTRAINT pk_mensaje_contacto PRIMARY KEY (id_mensaje_contacto),
    CONSTRAINT fk_mensaje_contacto_hotel FOREIGN KEY (id_hotel) REFERENCES hotel (id_hotel),
    CONSTRAINT fk_mensaje_contacto_atendido FOREIGN KEY (atendido_por) REFERENCES usuario (id_usuario),
    CONSTRAINT ck_mensaje_contacto_nombre CHECK (length(btrim(nombre)) BETWEEN 2 AND 100),
    CONSTRAINT ck_mensaje_contacto_correo CHECK (correo ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
    CONSTRAINT ck_mensaje_contacto_telefono CHECK (telefono IS NULL OR telefono ~ '^[0-9+\- ]{7,20}$'),
    CONSTRAINT ck_mensaje_contacto_asunto CHECK (asunto IN ('reservacion', 'informacion', 'sugerencia', 'otro')),
    CONSTRAINT ck_mensaje_contacto_mensaje CHECK (length(btrim(mensaje)) BETWEEN 10 AND 2000),
    CONSTRAINT ck_mensaje_contacto_estado CHECK (estado IN ('nuevo', 'leido', 'respondido', 'archivado')),
    CONSTRAINT ck_mensaje_contacto_atendido CHECK ((estado = 'nuevo') = (atendido_por IS NULL))
);

CREATE TRIGGER tr_mensaje_contacto_actualizado_en
    BEFORE UPDATE ON mensaje_contacto
    FOR EACH ROW EXECUTE FUNCTION tg_comun_actualizado_en();

CREATE INDEX ix_mensaje_contacto_hotel_estado ON mensaje_contacto (id_hotel, estado, creado_en DESC);

CREATE INDEX ix_mensaje_contacto_creado ON mensaje_contacto (creado_en);

INSERT INTO permiso (codigo, descripcion) VALUES
    ('CONTACTO_GESTIONAR', 'Leer los mensajes de contacto de la web y cambiar su estado');

INSERT INTO rol_permiso (id_rol, id_permiso)
SELECT r.id_rol, p.id_permiso
  FROM rol r JOIN permiso p ON p.codigo = 'CONTACTO_GESTIONAR'
 WHERE r.nombre IN ('administrador', 'oficinista');

INSERT INTO version_esquema (script) VALUES ('015_mensaje_contacto.sql');
RESET ROLE;