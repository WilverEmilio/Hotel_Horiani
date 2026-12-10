-- =============================================================================
-- 035_sp_contacto.sql
-- Stored procedures de los mensajes de contacto (RN-13, ver 015_mensaje_contacto.sql).
--
--   sp_contacto_crear_publico   formulario de la web (sin sesión)
--   sp_contacto_listar          bandeja del panel, por hotel
--   sp_contacto_cambiar_estado  leido / respondido / archivado (queda en bitácora)
--   sp_contacto_depurar         borra los mensajes de más de 6 meses (job diario)
--
-- Cada función quita el EXECUTE de PUBLIC de forma explícita: al crearse como
-- horiani_owner no le alcanza el ALTER DEFAULT PRIVILEGES de 012_permisos.sql.
-- =============================================================================

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'horiani_owner')
       AND has_schema_privilege('horiani_owner', 'public', 'CREATE') THEN
        SET ROLE horiani_owner;
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION sp_contacto_crear_publico(
    p_id_hotel  BIGINT,
    p_nombre    TEXT,
    p_correo    TEXT,
    p_telefono  TEXT,
    p_asunto    TEXT,
    p_mensaje   TEXT)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_nombre    TEXT := btrim(p_nombre);
    v_correo    TEXT := lower(btrim(p_correo));
    v_telefono  TEXT := NULLIF(btrim(p_telefono), '');
    v_mensaje   TEXT := btrim(p_mensaje);
    v_id        BIGINT;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM hotel h WHERE h.id_hotel = p_id_hotel AND h.activo) THEN
        PERFORM interno.sp_comun_error('HH404', 'hotel_no_encontrado', 'El hotel elegido no existe');
    END IF;

    PERFORM interno.sp_comun_exigir_texto(v_nombre, 'nombre');
    PERFORM interno.sp_comun_exigir_texto(v_correo, 'correo');
    PERFORM interno.sp_comun_exigir_texto(v_mensaje, 'mensaje');

    IF length(v_nombre) NOT BETWEEN 2 AND 100 THEN
        PERFORM interno.sp_comun_error('HH422', 'nombre_invalido', 'El nombre debe tener entre 2 y 100 caracteres');
    END IF;
    IF v_correo !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' OR length(v_correo) > 255 THEN
        PERFORM interno.sp_comun_error('HH422', 'correo_invalido', 'El correo no es válido');
    END IF;
    IF v_telefono IS NOT NULL AND v_telefono !~ '^[0-9+\- ]{7,20}$' THEN
        PERFORM interno.sp_comun_error('HH422', 'telefono_invalido', 'El teléfono no es válido');
    END IF;
    IF p_asunto IS NULL OR p_asunto NOT IN ('reservacion', 'informacion', 'sugerencia', 'otro') THEN
        PERFORM interno.sp_comun_error('HH422', 'asunto_invalido', 'El asunto no es válido');
    END IF;
    IF length(v_mensaje) NOT BETWEEN 10 AND 2000 THEN
        PERFORM interno.sp_comun_error('HH422', 'mensaje_invalido', 'El mensaje debe tener entre 10 y 2000 caracteres');
    END IF;

    INSERT INTO mensaje_contacto (id_hotel, nombre, correo, telefono, asunto, mensaje)
    VALUES (p_id_hotel, v_nombre, v_correo, v_telefono, p_asunto, v_mensaje)
    RETURNING id_mensaje_contacto INTO v_id;

    RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION sp_contacto_crear_publico(BIGINT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sp_contacto_crear_publico(BIGINT, TEXT, TEXT, TEXT, TEXT, TEXT) TO horiani_api;

CREATE OR REPLACE FUNCTION sp_contacto_listar(
    p_id_usuario_actor  BIGINT,
    p_id_hotel          BIGINT,
    p_estado            TEXT,
    p_pagina            INTEGER,
    p_tamano            INTEGER)
RETURNS TABLE (
    id_mensaje_contacto  BIGINT,
    nombre               VARCHAR,
    correo               CITEXT,
    telefono             VARCHAR,
    asunto               VARCHAR,
    mensaje              TEXT,
    estado               VARCHAR,
    atendido_por         CITEXT,
    creado_en            TIMESTAMPTZ,
    actualizado_en       TIMESTAMPTZ,
    total_registros      BIGINT)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
    v_actor interno.tp_actor;
BEGIN
    v_actor := interno.sp_comun_obtener_actor(p_id_usuario_actor);
    PERFORM interno.sp_comun_exigir_permiso(v_actor, 'CONTACTO_GESTIONAR');
    PERFORM interno.sp_comun_exigir_hotel(v_actor, p_id_hotel);
    PERFORM interno.sp_comun_validar_paginacion(p_pagina, p_tamano);
    IF p_estado IS NOT NULL AND p_estado NOT IN ('nuevo', 'leido', 'respondido', 'archivado') THEN
        PERFORM interno.sp_comun_error('HH422', 'estado_invalido', 'El estado no es válido');
    END IF;

    RETURN QUERY
    SELECT m.id_mensaje_contacto, m.nombre, m.correo, m.telefono, m.asunto, m.mensaje, m.estado,
           u.correo, m.creado_en, m.actualizado_en, count(*) OVER ()
      FROM mensaje_contacto m
      LEFT JOIN usuario u ON u.id_usuario = m.atendido_por
     WHERE m.id_hotel = p_id_hotel
       AND (p_estado IS NULL OR m.estado = p_estado)
     ORDER BY (m.estado <> 'nuevo'), m.creado_en DESC, m.id_mensaje_contacto DESC
     LIMIT p_tamano OFFSET (p_pagina - 1) * p_tamano;
END;
$$;

REVOKE ALL ON FUNCTION sp_contacto_listar(BIGINT, BIGINT, TEXT, INTEGER, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sp_contacto_listar(BIGINT, BIGINT, TEXT, INTEGER, INTEGER) TO horiani_api;

CREATE OR REPLACE FUNCTION sp_contacto_cambiar_estado(
    p_id_usuario_actor  BIGINT,
    p_id_mensaje        BIGINT,
    p_estado            TEXT)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_actor    interno.tp_actor;
    v_mensaje  mensaje_contacto%ROWTYPE;
BEGIN
    v_actor := interno.sp_comun_obtener_actor(p_id_usuario_actor);
    PERFORM interno.sp_comun_exigir_permiso(v_actor, 'CONTACTO_GESTIONAR');

    IF p_estado IS NULL OR p_estado NOT IN ('leido', 'respondido', 'archivado') THEN
        PERFORM interno.sp_comun_error('HH422', 'estado_invalido',
            'El estado debe ser leido, respondido o archivado');
    END IF;

    SELECT * INTO v_mensaje FROM mensaje_contacto m WHERE m.id_mensaje_contacto = p_id_mensaje FOR UPDATE;
    IF NOT FOUND THEN
        PERFORM interno.sp_comun_error('HH404', 'mensaje_no_encontrado', 'Mensaje no encontrado');
    END IF;
    BEGIN
        PERFORM interno.sp_comun_exigir_hotel(v_actor, v_mensaje.id_hotel);
    EXCEPTION WHEN SQLSTATE 'HH403' THEN
        PERFORM interno.sp_comun_error('HH404', 'mensaje_no_encontrado', 'Mensaje no encontrado');
    END;

    IF v_mensaje.estado = p_estado THEN
        RETURN;
    END IF;

    UPDATE mensaje_contacto m
       SET estado = p_estado, atendido_por = p_id_usuario_actor
     WHERE m.id_mensaje_contacto = p_id_mensaje;

    PERFORM interno.sp_comun_registrar_bitacora(p_id_usuario_actor, v_mensaje.id_hotel, 'contacto',
        'mensaje_contacto', p_id_mensaje::text, 'cambio_estado',
        jsonb_build_object('estado', v_mensaje.estado), jsonb_build_object('estado', p_estado));
END;
$$;

REVOKE ALL ON FUNCTION sp_contacto_cambiar_estado(BIGINT, BIGINT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sp_contacto_cambiar_estado(BIGINT, BIGINT, TEXT) TO horiani_api;

CREATE OR REPLACE FUNCTION sp_contacto_depurar()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_borrados INTEGER;
BEGIN
    IF NOT pg_try_advisory_xact_lock(hashtextextended('tarea:depurar_contacto', 0)) THEN
        RETURN 0;
    END IF;

    DELETE FROM mensaje_contacto m WHERE m.creado_en < now() - interval '6 months';
    GET DIAGNOSTICS v_borrados = ROW_COUNT;
    RETURN v_borrados;
END;
$$;

REVOKE ALL ON FUNCTION sp_contacto_depurar() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sp_contacto_depurar() TO horiani_api;

INSERT INTO version_esquema (script) VALUES ('035_sp_contacto.sql');
RESET ROLE;