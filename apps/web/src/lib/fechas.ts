const ZONA = 'America/Guatemala';

export function hoy(): string {
    return new Intl.DateTimeFormat(
        'en-CA', 
        { timeZone: ZONA}
    ).format(new Date());
}

export function sumarDias(fecha: string, dias: number): string {
    const d = new Date(`${fecha}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + dias);
    return d.toISOString().slice(0, 10);
}

export function noches(entrada: string, salida: string): number {
  return Math.round((Date.parse(`${salida}T12:00:00Z`) - Date.parse(`${entrada}T12:00:00Z`)) / 86_400_000);
}

export function fechaCorta(fecha: string): string {
  return new Intl.DateTimeFormat("es-GT", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${fecha}T12:00:00Z`));
}

export const esFecha = (texto: string | null): texto is string => !!texto && /^\d{4}-\d{2}-\d{2}$/.test(texto);