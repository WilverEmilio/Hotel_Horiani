export type EstadoReservacion =
  | "pendiente_pago"
  | "confirmada"
  | "en_curso"
  | "finalizada"
  | "cancelada"
  | "expirada"
  | "no_presentado";

export interface ReservacionResumen {
  idReservacion: number;
  codigo: string;
  hotel: string;
  fechaEntrada: string;
  fechaSalida: string;
  estado: EstadoReservacion;
  total: number;
  montoAnticipo: number;
  habitaciones: number;
  expiraEn: string | null;
}

export interface Pagina<T> {
  items: T[];
  pagina: number;
  tamanoPagina: number;
  totalRegistros: number;
}

export const ESTADOS: Record<EstadoReservacion, { texto: string; clase: string; icono: string }> = {
  pendiente_pago: { texto: "Pendiente de pago", clase: "bg-dorado-500/15 text-dorado-700", icono: "ti-clock-hour-4" },
  confirmada: { texto: "Confirmada", clase: "bg-exito/15 text-exito", icono: "ti-circle-check" },
  en_curso: { texto: "En curso", clase: "bg-marino-700/10 text-marino-700", icono: "ti-door-enter" },
  finalizada: { texto: "Finalizada", clase: "bg-arena-200 text-arena-800", icono: "ti-flag-check" },
  cancelada: { texto: "Cancelada", clase: "bg-error/10 text-error", icono: "ti-circle-x" },
  expirada: { texto: "Expirada", clase: "bg-arena-200 text-arena-800", icono: "ti-hourglass-off" },
  no_presentado: { texto: "No se presentó", clase: "bg-arena-200 text-arena-800", icono: "ti-user-off" },
};

export const puedePagar = (r: { estado: EstadoReservacion; expiraEn: string | null }) =>
  r.estado === "pendiente_pago" && !!r.expiraEn && new Date(r.expiraEn).getTime() > Date.now();

export const horaGuatemala = (iso: string) =>
  new Intl.DateTimeFormat("es-GT", { hour: "numeric", minute: "2-digit", timeZone: "America/Guatemala" }).format(
    new Date(iso),
  );