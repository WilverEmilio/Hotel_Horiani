"""Revisa la base de datos misma: si alguien agrega un stored procedure sin las protecciones,
estas pruebas fallan (S-03). Se conectan con el usuario de la API, el mismo de producción."""
import psycopg
import pytest

from app.config.entorno import obtener_configuracion


@pytest.fixture(scope="module")
def bd():
    with psycopg.connect(obtener_configuracion().dsn) as conexion:
        yield conexion


def _lista(bd, consulta: str) -> list[str]:
    return [fila[0] for fila in bd.execute(consulta).fetchall()]

SP_APROVISIONAMIENTO = ("sp_seguridad_crear_administrador_semilla", "sp_seguridad_establecer_contrasena_inicial")


def test_todos_los_sp_publicos_estan_protegidos(bd):
    """SECURITY DEFINER, search_path fijo y permiso de ejecución para la API (salvo los de aprovisionamiento)."""
    mal = _lista(bd, f"""
        SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname LIKE 'sp\\_%'
           AND p.proname NOT IN {SP_APROVISIONAMIENTO}
           AND (NOT p.prosecdef
                OR NOT coalesce(array_to_string(p.proconfig, ',') LIKE '%search_path=%', false)
                OR NOT has_function_privilege('horiani_api', p.oid, 'EXECUTE'))""")
    assert mal == []


def test_la_api_no_puede_aprovisionar(bd):
    """H-04: con las credenciales de la API no se crean administradores ni se ponen contraseñas."""
    for sp in SP_APROVISIONAMIENTO:
        assert bd.execute("SELECT has_function_privilege('horiani_api', %s::regproc, 'EXECUTE')", (sp,)).fetchone()[0] is False
        assert bd.execute("SELECT has_function_privilege('horiani_ops', %s::regproc, 'EXECUTE')", (sp,)).fetchone()[0] is True


def test_ops_solo_puede_aprovisionar(bd):
    """El usuario de aprovisionamiento no puede usar ningún otro SP."""
    extra = _lista(bd, f"""
        SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname LIKE 'sp\\_%'
           AND p.proname NOT IN {SP_APROVISIONAMIENTO}
           AND has_function_privilege('horiani_ops', p.oid, 'EXECUTE')""")
    assert extra == []


def test_solo_nuestros_roles_tienen_permisos(bd):
    """Nadie más (PUBLIC, o anon/authenticated/service_role en Supabase) puede ejecutar SP ni tocar tablas."""
    ajenos = _lista(bd, """
        WITH nuestros AS (SELECT oid FROM pg_roles WHERE rolname IN ('horiani_owner', 'horiani_api', 'horiani_ops'))
        SELECT p.proname || ' -> ' || CASE WHEN a.grantee = 0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END
          FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
         WHERE n.nspname IN ('public', 'interno')
           AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
           AND a.grantee NOT IN (SELECT oid FROM nuestros)
        UNION ALL
        SELECT c.relname || ' -> ' || CASE WHEN a.grantee = 0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END
          FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
         CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,
               acldefault(CASE WHEN c.relkind = 'S' THEN 's' ELSE 'r' END::"char", c.relowner))) a
         WHERE n.nspname IN ('public', 'interno') AND c.relkind IN ('r', 'p', 'v', 'S')
           AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = c.oid AND d.deptype = 'e')
           AND a.grantee NOT IN (SELECT oid FROM nuestros)""")
    assert ajenos == []


def test_la_api_no_puede_tocar_ninguna_tabla(bd):
    con_permiso = _lista(bd, """
        SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'public' AND c.relkind = 'r'
           AND has_table_privilege('horiani_api', c.oid, 'SELECT, INSERT, UPDATE, DELETE')""")
    assert con_permiso == []


def test_la_api_no_puede_usar_el_esquema_interno(bd):
    assert bd.execute("SELECT has_schema_privilege('horiani_api', 'interno', 'USAGE')").fetchone()[0] is False


def test_ninguna_rutina_interna_es_security_definer(bd):
    assert _lista(bd, """
        SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'interno' AND p.prosecdef""") == []
    
def test_nada_nuestro_es_del_superusuario(bd):
    """M-07: tablas y rutinas son de horiani_owner (sin superusuario), salvo las de las extensiones."""
    de_superusuario = _lista(bd, """
        SELECT p.proname FROM pg_proc p
          JOIN pg_namespace n ON n.oid = p.pronamespace
          JOIN pg_roles r ON r.oid = p.proowner
         WHERE n.nspname IN ('public', 'interno') AND r.rolsuper
           AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
        UNION ALL
        SELECT c.relname FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
          JOIN pg_roles r ON r.oid = c.relowner
         WHERE n.nspname IN ('public', 'interno') AND c.relkind IN ('r', 'v') AND r.rolsuper""")
    assert de_superusuario == []