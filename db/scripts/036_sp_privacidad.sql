-- =============================================================================
-- 036_sp_privacidad.sql
-- Privacidad y consentimiento (paso 6F, ver 016_privacidad.sql).
--
-- Reemplaza (con DROP, porque cambian los parámetros o la regla):
--   sp_seguridad_registrar_cliente      documento opcional; guarda los consentimientos
--   sp_clientes_actualizar_mi_perfil    el cliente puede agregar su documento (una sola vez)
--   sp_reservaciones_hacer_checkin      exige el documento del titular
-- Nuevos:
--   sp_clientes_mis_datos               todo lo que el sistema guarda del cliente (JSON)
--   sp_clientes_cambiar_marketing       dar o retirar el permiso de marketing (perfil)
--   sp_clientes_baja_marketing          baja con un clic desde el correo (sin sesión)
--   sp_clientes_eliminar_mi_cuenta      anonimiza la cuenta al instante
--
-- Las tres primeras siguen escritas en 021, 026 y 025 (nunca se edita un script ya
-- aplicado, ver db/README.md): en una base nueva se crean ahí y este script las reemplaza.
-- Cada función quita el EXECUTE de PUBLIC de forma explícita (ver 035_sp_contacto.sql).
-- =============================================================================
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'horiani_owner')
       AND has_schema_privilege('horiani_owner', 'public', 'CREATE') THEN
        SET ROLE horiani_owner;
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION interno.sp_clientes_normalizar_documento(
    p_tipo_documento    TEXT,
    p_numero_documento  TEXT,
    OUT tipo_documento   TEXT,
    OUT numero_documento TEXT)
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
BEGIN
    tipo_documento := NULLIF(lower(btrim(p_tipo_documento)), '');
    numero_documento := NULLIF(regexp_replace(COALESCE(p_numero_documento, ''), '[\s-]', '', 'g'), '');
    IF (tipo_documento IS NULL) <> (numero_documento IS NULL) THEN
        PERFORM interno.sp_comun_error('HH422', 'documento_incompleto',
            'Indique el tipo y el número de documento, o ninguno de los dos');
    END IF;
    IF tipo_documento IS NOT NULL AND tipo_documento NOT IN ('dpi', 'pasaporte') THEN
        PERFORM interno.sp_comun_error('HH422', 'tipo_documento_invalido', 'El tipo de documento debe ser DPI o pasaporte');
    END IF;
    IF tipo_documento = 'dpi' AND numero_documento !~ '^[0-9]{13}$' THEN
        PERFORM interno.sp_comun_error('HH422', 'dpi_invalido', 'El DPI tiene 13 dígitos');
    END IF;
END;
$$;

DROP FUNCTION IF EXISTS sp_seguridad_registrar_cliente(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT);

CREATE OR REPLACE FUNCTION sp_seguridad_registrar_cliente(
    p_correo              TEXT,
    p_contrasena_hash     TEXT,
    p_nombres             TEXT,
    p_apellidos           TEXT,
    p_telefono            TEXT,
    p_tipo_documento      TEXT,
    p_numero_documento    TEXT,
    p_pais                TEXT,
    p_version_terminos    TEXT    DEFAULT NULL,
    p_version_privacidad  TEXT    DEFAULT NULL,
    p_acepta_marketing    BOOLEAN DEFAULT FALSE)
RETURNS TABLE (id_usuario BIGINT, id_cliente BIGINT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
    v_id_usuario  BIGINT;
    v_id_cliente  BIGINT;
    v_documento   RECORD;
    v_restriccion TEXT;
BEGIN
    PERFORM interno.sp_comun_exigir_texto(p_correo, 'correo');
    PERFORM interno.sp_comun_exigir_texto(p_contrasena_hash, 'contraseña');
    PERFORM interno.sp_comun_exigir_texto(p_nombres, 'nombres');
    PERFORM interno.sp_comun_exigir_texto(p_apellidos, 'apellidos');
    PERFORM interno.sp_comun_exigir_texto(p_telefono, 'teléfono');
    IF (NULLIF(btrim(p_version_terminos), '') IS NULL) <> (NULLIF(btrim(p_version_privacidad), '') IS NULL) THEN
        PERFORM interno.sp_comun_error('HH422', 'consentimiento_incompleto',
            'Debe aceptar los términos y la política de privacidad');
    END IF;

    v_documento := interno.sp_clientes_normalizar_documento(p_tipo_documento, p_numero_documento);

    IF EXISTS (SELECT 1 FROM usuario u WHERE u.correo = btrim(p_correo)::citext) THEN
        PERFORM interno.sp_comun_error('HH409', 'correo_registrado', 'Ya existe una cuenta con ese correo');
    END IF;

    IF v_documento.numero_documento IS NOT NULL AND EXISTS (
        SELECT 1 FROM cliente c
         WHERE c.tipo_documento = v_documento.tipo_documento
           AND c.numero_documento = v_documento.numero_documento) THEN
        PERFORM interno.sp_comun_error('HH409', 'documento_registrado',
            'Ya existe un cliente con ese documento. Acérquese a recepción para vincular su cuenta');
    END IF;

    INSERT INTO usuario (correo, contrasena_hash, id_rol)
    VALUES (lower(btrim(p_correo)), p_contrasena_hash,
            (SELECT r.id_rol FROM rol r WHERE r.nombre = 'cliente'))
    RETURNING usuario.id_usuario INTO v_id_usuario;

    INSERT INTO cliente (id_usuario, nombres, apellidos, telefono, tipo_documento, numero_documento, pais,
                         acepta_marketing)
    VALUES (v_id_usuario, btrim(p_nombres), btrim(p_apellidos), btrim(p_telefono),
            v_documento.tipo_documento, v_documento.numero_documento,
            COALESCE(NULLIF(btrim(p_pais), ''), 'Guatemala'), COALESCE(p_acepta_marketing, FALSE))
    RETURNING cliente.id_cliente INTO v_id_cliente;

    IF NULLIF(btrim(p_version_terminos), '') IS NOT NULL THEN
        INSERT INTO consentimiento (id_usuario, tipo, version, otorgado, origen) VALUES
            (v_id_usuario, 'terminos', btrim(p_version_terminos), TRUE, 'registro'),
            (v_id_usuario, 'privacidad', btrim(p_version_privacidad), TRUE, 'registro'),
            (v_id_usuario, 'marketing', NULL, COALESCE(p_acepta_marketing, FALSE), 'registro');
    END IF;

    RETURN QUERY SELECT v_id_usuario, v_id_cliente;
EXCEPTION
    WHEN unique_violation THEN
        PERFORM interno.sp_comun_error('HH409', 'registro_duplicado', 'El correo o el documento ya están registrados');
    WHEN check_violation THEN
        GET STACKED DIAGNOSTICS v_restriccion = CONSTRAINT_NAME;
        PERFORM interno.sp_comun_error('HH422', v_restriccion, 'Los datos no tienen un formato válido');
END;
$$;

DROP FUNCTION IF EXISTS sp_clientes_actualizar_mi_perfil(BIGINT, TEXT, TEXT, TEXT, TEXT);

CREATE OR REPLACE FUNCTION sp_clientes_actualizar_mi_perfil(
    p_id_usuario_actor  BIGINT,
    p_nombres           TEXT,
    p_apellidos         TEXT,
    p_telefono          TEXT,
    p_pais              TEXT,
    p_tipo_documento    TEXT DEFAULT NULL,
    p_numero_documento  TEXT DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_actor      interno.tp_actor;
    v_anterior   JSONB;
    v_actual     cliente%ROWTYPE;
    v_documento  RECORD;
BEGIN
    v_actor := interno.sp_comun_obtener_actor(p_id_usuario_actor);
    PERFORM interno.sp_comun_exigir_permiso(v_actor, 'RESERVAR');
    IF v_actor.id_cliente IS NULL THEN
        PERFORM interno.sp_comun_error('HH403', 'cliente_inactivo', 'Su cuenta de cliente no está activa');
    END IF;
    PERFORM interno.sp_comun_exigir_texto(p_nombres, 'nombres');
    PERFORM interno.sp_comun_exigir_texto(p_apellidos, 'apellidos');
    PERFORM interno.sp_comun_exigir_texto(p_telefono, 'teléfono');
    v_documento := interno.sp_clientes_normalizar_documento(p_tipo_documento, p_numero_documento);

    SELECT c.* INTO v_actual FROM cliente c WHERE c.id_cliente = v_actor.id_cliente FOR UPDATE;
    v_anterior := to_jsonb(v_actual);

    IF v_documento.numero_documento IS NOT NULL THEN
        IF v_actual.numero_documento IS NOT NULL
           AND (v_actual.tipo_documento, v_actual.numero_documento)
               IS DISTINCT FROM (v_documento.tipo_documento, v_documento.numero_documento) THEN
            PERFORM interno.sp_comun_error('HH409', 'documento_no_editable',
                'Para cambiar su documento, acérquese a recepción con el documento a la vista');
        END IF;
        IF EXISTS (SELECT 1 FROM cliente c
                    WHERE c.tipo_documento = v_documento.tipo_documento
                      AND c.numero_documento = v_documento.numero_documento
                      AND c.id_cliente <> v_actor.id_cliente) THEN
            PERFORM interno.sp_comun_error('HH409', 'documento_registrado',
                'Ese documento ya está registrado. Acérquese a recepción para revisarlo');
        END IF;
    END IF;

    UPDATE cliente c
       SET nombres = btrim(p_nombres), apellidos = btrim(p_apellidos), telefono = btrim(p_telefono),
           pais = COALESCE(NULLIF(btrim(p_pais), ''), c.pais),
           tipo_documento = COALESCE(c.tipo_documento, v_documento.tipo_documento),
           numero_documento = COALESCE(c.numero_documento, v_documento.numero_documento)
     WHERE c.id_cliente = v_actor.id_cliente;

    PERFORM interno.sp_comun_registrar_bitacora(p_id_usuario_actor, NULL, 'clientes', 'cliente',
        v_actor.id_cliente::text, 'modificar', v_anterior,
        (SELECT to_jsonb(c) FROM cliente c WHERE c.id_cliente = v_actor.id_cliente));
END;
$$;

CREATE OR REPLACE FUNCTION sp_reservaciones_hacer_checkin(p_id_usuario_actor BIGINT, p_id_reservacion BIGINT)
RETURNS TABLE (id_reservacion BIGINT, estado VARCHAR, habitaciones TEXT, saldo DECIMAL(10,2))
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
    v_actor       interno.tp_actor;
    v_id_hotel    BIGINT;
    v_res         reservacion%ROWTYPE;
    v_hoy         DATE;
    v_no_listas   TEXT;
BEGIN
    v_actor := interno.sp_comun_obtener_actor(p_id_usuario_actor);
    PERFORM interno.sp_comun_exigir_permiso(v_actor, 'RESERVACIONES_GESTIONAR');
    v_id_hotel := interno.sp_reservaciones_exigir_acceso(v_actor, p_id_reservacion);
    v_hoy := interno.sp_comun_hoy();

    SELECT r.* INTO v_res FROM reservacion r WHERE r.id_reservacion = p_id_reservacion FOR UPDATE;
    IF v_res.estado <> 'confirmada' THEN
        PERFORM interno.sp_comun_error('HH409', 'checkin_no_permitido',
            'Solo se hace check-in de reservaciones confirmadas (con anticipo pagado)');
    END IF;
    IF v_hoy < v_res.fecha_entrada THEN
        PERFORM interno.sp_comun_error('HH409', 'checkin_anticipado',
            format('El check-in de esta reservación es a partir del %s', to_char(v_res.fecha_entrada, 'DD/MM/YYYY')));
    END IF;
    IF v_hoy >= v_res.fecha_salida THEN
        PERFORM interno.sp_comun_error('HH409', 'checkin_vencido', 'La fecha de salida de esta reservación ya pasó');
    END IF;
    IF EXISTS (SELECT 1 FROM cliente c WHERE c.id_cliente = v_res.id_cliente AND c.numero_documento IS NULL) THEN
        PERFORM interno.sp_comun_error('HH409', 'documento_requerido',
            'Registre el DPI o pasaporte del cliente antes de hacer el check-in');
    END IF;

    PERFORM 1 FROM habitacion h
      JOIN reservacion_habitacion rh ON rh.id_habitacion = h.id_habitacion
     WHERE rh.id_reservacion = p_id_reservacion
     ORDER BY h.id_habitacion
       FOR UPDATE OF h;

    SELECT string_agg(h.numero || ' (' || replace(h.estado, '_', ' ') || ')', ', ' ORDER BY h.numero)
      INTO v_no_listas
      FROM reservacion_habitacion rh
      JOIN habitacion h ON h.id_habitacion = rh.id_habitacion
     WHERE rh.id_reservacion = p_id_reservacion
       AND h.estado <> 'disponible';
    IF v_no_listas IS NOT NULL THEN
        PERFORM interno.sp_comun_error('HH409', 'habitacion_no_lista',
            'Habitaciones que aún no están listas: ' || v_no_listas || '. Reasígnelas o espere a limpieza');
    END IF;

    UPDATE habitacion h SET estado = 'ocupada'
      FROM reservacion_habitacion rh
     WHERE rh.id_habitacion = h.id_habitacion AND rh.id_reservacion = p_id_reservacion;

    PERFORM interno.sp_reservaciones_cambiar_estado(p_id_reservacion, 'en_curso', p_id_usuario_actor, 'Check-in');

    RETURN QUERY
    SELECT p_id_reservacion, 'en_curso'::varchar,
           (SELECT string_agg(h.numero, ', ' ORDER BY h.numero) FROM reservacion_habitacion rh
              JOIN habitacion h ON h.id_habitacion = rh.id_habitacion WHERE rh.id_reservacion = p_id_reservacion),
           s.saldo
      FROM interno.sp_pagos_resumen(p_id_reservacion) s;
END;
$$;

CREATE OR REPLACE FUNCTION sp_clientes_mis_datos(p_id_usuario_actor BIGINT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_actor  interno.tp_actor;
BEGIN
    v_actor := interno.sp_comun_obtener_actor(p_id_usuario_actor);
    PERFORM interno.sp_comun_exigir_permiso(v_actor, 'RESERVAR');
    IF v_actor.id_cliente IS NULL THEN
        PERFORM interno.sp_comun_error('HH403', 'cliente_inactivo', 'Su cuenta de cliente no está activa');
    END IF;

    RETURN (
        SELECT jsonb_build_object(
            'generado_en', now(),
            'cuenta', jsonb_build_object(
                'correo', u.correo,
                'creada_en', u.creado_en,
                'ultimo_acceso_en', u.ultimo_acceso_en),
            'datos_personales', jsonb_build_object(
                'nombres', c.nombres,
                'apellidos', c.apellidos,
                'telefono', c.telefono,
                'tipo_documento', c.tipo_documento,
                'numero_documento', c.numero_documento,
                'pais', c.pais),
            'marketing', jsonb_build_object('acepta', c.acepta_marketing),
            'consentimientos', COALESCE((
                SELECT jsonb_agg(jsonb_build_object(
                           'tipo', k.tipo, 'version', k.version, 'otorgado', k.otorgado,
                           'origen', k.origen, 'fecha', k.creado_en) ORDER BY k.creado_en, k.id_consentimiento)
                  FROM consentimiento k WHERE k.id_usuario = u.id_usuario), '[]'::jsonb),
            'reservaciones', COALESCE((
                SELECT jsonb_agg(jsonb_build_object(
                           'codigo', r.codigo, 'hotel', h.nombre,
                           'fecha_entrada', r.fecha_entrada, 'fecha_salida', r.fecha_salida,
                           'estado', r.estado, 'total', r.total, 'creada_en', r.creado_en) ORDER BY r.creado_en DESC)
                  FROM reservacion r JOIN hotel h ON h.id_hotel = r.id_hotel
                 WHERE r.id_cliente = c.id_cliente), '[]'::jsonb),
            'pagos', COALESCE((
                SELECT jsonb_agg(jsonb_build_object(
                           'reservacion', r.codigo, 'tipo', p.tipo, 'metodo', p.metodo,
                           'monto', p.monto, 'estado', p.estado, 'fecha', p.creado_en) ORDER BY p.creado_en DESC)
                  FROM pago p JOIN reservacion r ON r.id_reservacion = p.id_reservacion
                 WHERE r.id_cliente = c.id_cliente), '[]'::jsonb),
            'sesiones_activas', (
                SELECT count(*) FROM token_refresco t
                 WHERE t.id_usuario = u.id_usuario AND t.revocado_en IS NULL
                   AND t.usado_en IS NULL AND t.expira_en > now()))
          FROM usuario u
          JOIN cliente c ON c.id_usuario = u.id_usuario
         WHERE u.id_usuario = p_id_usuario_actor);
END;
$$;

CREATE OR REPLACE FUNCTION sp_clientes_cambiar_marketing(p_id_usuario_actor BIGINT, p_acepta BOOLEAN)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_actor   interno.tp_actor;
    v_actual  BOOLEAN;
BEGIN
    v_actor := interno.sp_comun_obtener_actor(p_id_usuario_actor);
    PERFORM interno.sp_comun_exigir_permiso(v_actor, 'RESERVAR');
    IF v_actor.id_cliente IS NULL THEN
        PERFORM interno.sp_comun_error('HH403', 'cliente_inactivo', 'Su cuenta de cliente no está activa');
    END IF;
    IF p_acepta IS NULL THEN
        PERFORM interno.sp_comun_error('HH422', 'dato_requerido', 'Indique si acepta o no recibir promociones');
    END IF;

    SELECT c.acepta_marketing INTO v_actual FROM cliente c WHERE c.id_cliente = v_actor.id_cliente FOR UPDATE;
    IF v_actual IS DISTINCT FROM p_acepta THEN
        UPDATE cliente c SET acepta_marketing = p_acepta WHERE c.id_cliente = v_actor.id_cliente;
        INSERT INTO consentimiento (id_usuario, tipo, otorgado, origen)
        VALUES (p_id_usuario_actor, 'marketing', p_acepta, 'perfil');
    END IF;
    RETURN p_acepta;
END;
$$;

CREATE OR REPLACE FUNCTION sp_clientes_baja_marketing(p_token UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_id_usuario  BIGINT;
BEGIN
    UPDATE cliente c SET acepta_marketing = FALSE
     WHERE c.token_baja = p_token AND c.acepta_marketing AND c.id_usuario IS NOT NULL
    RETURNING c.id_usuario INTO v_id_usuario;

    IF v_id_usuario IS NOT NULL THEN
        INSERT INTO consentimiento (id_usuario, tipo, otorgado, origen)
        VALUES (v_id_usuario, 'marketing', FALSE, 'enlace_baja');
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION sp_clientes_eliminar_mi_cuenta(p_id_usuario_actor BIGINT)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_actor   interno.tp_actor;
    v_correo  CITEXT;
BEGIN
    v_actor := interno.sp_comun_obtener_actor(p_id_usuario_actor);
    PERFORM interno.sp_comun_exigir_permiso(v_actor, 'RESERVAR');
    IF v_actor.id_cliente IS NULL THEN
        PERFORM interno.sp_comun_error('HH403', 'cliente_inactivo', 'Su cuenta de cliente no está activa');
    END IF;

    PERFORM 1 FROM cliente c WHERE c.id_cliente = v_actor.id_cliente FOR UPDATE;
    IF EXISTS (SELECT 1 FROM reservacion r
                WHERE r.id_cliente = v_actor.id_cliente
                  AND r.estado IN ('pendiente_pago', 'confirmada', 'en_curso')) THEN
        PERFORM interno.sp_comun_error('HH409', 'cliente_con_reservaciones',
            'Tiene reservaciones activas. Cuando terminen (o si las cancela con el hotel) podrá eliminar su cuenta');
    END IF;

    SELECT u.correo INTO v_correo FROM usuario u WHERE u.id_usuario = p_id_usuario_actor FOR UPDATE;

    PERFORM set_config('horiani.anonimizar_cliente', v_actor.id_cliente::text, true);
    UPDATE bitacora b
       SET valor_anterior = CASE WHEN b.valor_anterior IS NULL THEN NULL ELSE '{"anonimizado": true}'::jsonb END,
           valor_nuevo = CASE WHEN b.valor_nuevo IS NULL THEN NULL ELSE '{"anonimizado": true}'::jsonb END
     WHERE b.entidad = 'cliente' AND b.id_registro = v_actor.id_cliente::text;
    PERFORM set_config('horiani.anonimizar_cliente', '', true);

    UPDATE cliente c
       SET nombres = 'Cliente', apellidos = 'eliminado', telefono = '0000000',
           tipo_documento = NULL, numero_documento = NULL, pais = 'No indicado',
           acepta_marketing = FALSE, token_baja = gen_random_uuid(),
           activo = FALSE, anonimizado_en = now()
     WHERE c.id_cliente = v_actor.id_cliente;

    UPDATE usuario u
       SET correo = 'eliminado-' || u.id_usuario || '@anonimo.invalid', contrasena_hash = NULL,
           activo = FALSE, intentos_fallidos = 0, bloqueado_hasta = NULL
     WHERE u.id_usuario = p_id_usuario_actor;
    DELETE FROM token_refresco t WHERE t.id_usuario = p_id_usuario_actor;
    DELETE FROM enlace_contrasena e WHERE e.id_usuario = p_id_usuario_actor;

    DELETE FROM mensaje_contacto m WHERE m.correo = v_correo;

    INSERT INTO consentimiento (id_usuario, tipo, otorgado, origen)
    VALUES (p_id_usuario_actor, 'marketing', FALSE, 'eliminacion');
    PERFORM interno.sp_comun_registrar_bitacora(p_id_usuario_actor, NULL, 'clientes', 'cliente',
        v_actor.id_cliente::text, 'desactivar', '{"cuenta": "activa"}'::jsonb, '{"anonimizado": true}'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION
    interno.sp_clientes_normalizar_documento(TEXT, TEXT),
    sp_seguridad_registrar_cliente(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN),
    sp_clientes_actualizar_mi_perfil(BIGINT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT),
    sp_reservaciones_hacer_checkin(BIGINT, BIGINT),
    sp_clientes_mis_datos(BIGINT),
    sp_clientes_cambiar_marketing(BIGINT, BOOLEAN),
    sp_clientes_baja_marketing(UUID),
    sp_clientes_eliminar_mi_cuenta(BIGINT)
FROM PUBLIC;

GRANT EXECUTE ON FUNCTION
    sp_seguridad_registrar_cliente(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN),
    sp_clientes_actualizar_mi_perfil(BIGINT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT),
    sp_reservaciones_hacer_checkin(BIGINT, BIGINT),
    sp_clientes_mis_datos(BIGINT),
    sp_clientes_cambiar_marketing(BIGINT, BOOLEAN),
    sp_clientes_baja_marketing(UUID),
    sp_clientes_eliminar_mi_cuenta(BIGINT)
TO horiani_api;

INSERT INTO version_esquema (script) VALUES ('036_sp_privacidad.sql');

RESET ROLE;