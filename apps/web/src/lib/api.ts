export const URL_API = (
    import.meta.env.PUBLIC_API_URL ?? 'http://localhost:8000'
).replace(/\/+$/, "");

export interface Imagen{
    url: string;
    textoAlternativo: string | null;
}

export interface Hotel {
    idHotel: number;
    nombre: string;
    slug: string;
    direccion: string;
    ciudad: string;
    telefono: string | null;
    correo: string | null;
    porcentajeAnticipo: number;
}

export interface HotelDetalle extends Hotel {
    horaCheckout: string;
    carrusel: Imagen[];
    galeria: Imagen[];
}

export interface Servicio {
    idServicio: number;
    nombre: string;
    icono: string | null;
}

export interface TipoHabitacion {
    idTipoHabitacion: number;
    nombre: string;
    descripcion:  string | null; 
    capacidadMaxima: number;
    precioBase: number;
    servicios: Servicio[];
    imagenes: Imagen[];
}

export interface BloqueContenido {
    seccion: string;
    clave: string;
    tipo: 'texto' | 'html' | 'imagen' | 'lista' | string;
    valor: unknown;
    orden: number;
    deHotel: boolean;
}

export type ContenidoPagina = Record<string, Record<string, unknown>>;

export class ErrorApi extends Error {
    constructor(
        public readonly ruta: string,
        public readonly estado: number,
        public readonly codigo?: string,
    ){
        super(
            `La API respondió ${estado}${codigo ? ` (${codigo})` : ""} en ${ruta}`
        );
        this.name = 'ErrorApi';
    }
}

async function obtener<T>(ruta: string): Promise<T> {
    let respuesta: Response;
    try {
        respuesta = await fetch(`${URL_API}/api/v1${ruta}`, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(10_000),
        });
    } catch (e) {
        throw new Error(
            `No se pudo conectar con la API en ${URL_API} (${ruta}) o tardó más de 10 s. ¿Están encendidas la API y la base de datos (docker compose ps)? Revise PUBLIC_API_URL en apps/web/.env`,
            {cause: e},
        );
    }
    if (!respuesta.ok) {
        const cuerpo = await respuesta.json().catch(() => null);
        throw new ErrorApi (ruta, respuesta.status, cuerpo?.codigo);
    }
    const cuerpo = (await respuesta.json()) as {
        mensaje: string;
        datos: T
    };
    return cuerpo.datos;
}

let cacheHoteles: Promise<Hotel[]> | undefined;

export const api = {
  hoteles: () => {
    if (!import.meta.env.PROD) return obtener<Hotel[]>("/publico/hoteles");
    return (cacheHoteles ??= obtener<Hotel[]>("/publico/hoteles"));
  },

  hotel: (slug: string) => obtener<HotelDetalle>(`/publico/hoteles/${encodeURIComponent(slug)}`),

  servicios: () => obtener<Servicio[]>("/publico/servicios"),

  tiposHabitacion: (idHotel: number) => obtener<TipoHabitacion[]>(`/publico/hoteles/${idHotel}/tipos-habitacion`),

  contenido: (slug: string, pagina: string) =>
    obtener<BloqueContenido[]>(
      `/publico/hoteles/${encodeURIComponent(slug)}/contenido/${encodeURIComponent(pagina)}`,
    ),
};

export function agruparContenido(bloques: BloqueContenido[]): ContenidoPagina {
    const resultado: ContenidoPagina = {};
    for (const b of [...bloques].sort((a,z) => a.orden - z.orden)) {
        (resultado[b.seccion] ??= {}) [b.clave] = b.valor;
    }
    return resultado;
}

export function formatoQuetzales(monto: number): string {
  return new Intl.NumberFormat("es-GT", { style: "currency", currency: "GTQ" }).format(monto);
}