import { URL_API } from "./api";

export interface Perfil {
  idUsuario: number;
  correo: string;
  rol: string;
  idCliente: number | null;
  nombres: string | null;
  apellidos: string | null;
  telefono: string | null;
}

export interface DatosRegistro {
  correo: string;
  contrasena: string;
  nombres: string;
  apellidos: string;
  telefono: string;
  tipoDocumento: "dpi" | "pasaporte";
  numeroDocumento: string;
  pais: string;
}

export class ErrorSesion extends Error {
  constructor(
    mensaje: string,
    public readonly estado: number,
    public readonly codigo?: string,
    public readonly campos: Record<string, string> = {},
  ) {
    super(mensaje);
    this.name = "ErrorSesion";
  }
}

const BASE = `${URL_API}/api/v1`;
let tokenAcceso: string | null = null;
let renovacionEnCurso: Promise<boolean> | null = null;
let perfilActual: Perfil | null = null;
const oyentes = new Set<(p: Perfil | null) => void>();

function avisar(p: Perfil | null) {
  perfilActual = p;
  oyentes.forEach((f) => f(p));
}

export function alCambiarSesion(f: (p: Perfil | null) => void): () => void {
  oyentes.add(f);
  return () => oyentes.delete(f);
}

async function leerError(r: Response): Promise<ErrorSesion> {
  const cuerpo = await r.json().catch(() => null);
  const campos: Record<string, string> = {};
  for (const d of cuerpo?.detalles ?? []) {
    const campo = String(d.campo ?? "").split(".").pop();
    if (campo) campos[campo] = d.mensaje;
  }
  return new ErrorSesion(cuerpo?.mensaje ?? "Ocurrió un error. Intente de nuevo.", r.status, cuerpo?.codigo, campos);
}

async function auth(ruta: string, cuerpo?: unknown): Promise<Response> {
  return fetch(`${BASE}/auth${ruta}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    signal: AbortSignal.timeout(20_000),
  });
}

async function renovarAhora(): Promise<boolean> {
  const r = await auth("/renovar");
  if (!r.ok) {
    tokenAcceso = null;
    return false;
  }
  tokenAcceso = (await r.json()).datos.accessToken;
  return true;
}

function renovar(): Promise<boolean> {
  renovacionEnCurso ??= (
    navigator.locks
      ? navigator.locks.request("horiani-renovar-sesion", renovarAhora)
      : renovarAhora()
  )
    .catch(() => false)
    .finally(() => {
      renovacionEnCurso = null;
    });
  return renovacionEnCurso;
}


export async function pedir<T>(ruta: string, opciones: RequestInit = {}): Promise<T> {
  if (!tokenAcceso && !(await renovar())) {
    throw new ErrorSesion("Inicie sesión para continuar.", 401, "sin_sesion");
  }
  const hacer = () =>
    fetch(`${BASE}${ruta}`, {
      ...opciones,
      headers: {
        "Content-Type": "application/json",
        ...opciones.headers,
        Authorization: `Bearer ${tokenAcceso}`,
      },
      signal: opciones.signal ?? AbortSignal.timeout(20_000),
    });

  let r = await hacer();
  if (r.status === 401 && (await renovar())) r = await hacer();
  if (r.status === 401) avisar(null);
  if (!r.ok) throw await leerError(r);
  return (await r.json()).datos as T;
}

export async function recuperarSesion(): Promise<Perfil | null> {
  if (perfilActual) return perfilActual;
  if (!(await renovar())) {
    avisar(null);
    return null;
  }
  try {
    const perfil = await pedir<Perfil>("/auth/perfil");
    avisar(perfil);
    return perfil;
  } catch {
    avisar(null);
    return null;
  }
}

async function abrir(ruta: string, cuerpo: unknown): Promise<Perfil> {
  const r = await auth(ruta, cuerpo);
  if (!r.ok) throw await leerError(r);
  const datos = (await r.json()).datos;
  tokenAcceso = datos.accessToken;
  avisar(datos.usuario as Perfil);
  return datos.usuario as Perfil;
}

export const iniciarSesion = (correo: string, contrasena: string) =>
  abrir("/iniciar-sesion", { correo, contrasena });

export const registrarse = (datos: DatosRegistro) => abrir("/registro", datos);

export async function cerrarSesion(): Promise<void> {
  await auth("/cerrar-sesion").catch(() => undefined);
  tokenAcceso = null;
  avisar(null);
}