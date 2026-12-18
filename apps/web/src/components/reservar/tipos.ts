import type { TipoHabitacion } from "../../lib/api";

export interface HotelReserva {
    idHotel: number;
    nombre: string;
    slug: string;
    ciudad: string;
    direccion: string;
    porcentajeAnticipo: number;
    tipos: TipoHabitacion[];
}

export interface Busqueda {
    idHotel: number;
    entrada: string;
    salida: string;
    huespedes: number;
}

export interface Disponible {
    idTipoHabitacion: number;
    nombre: string;
    descripcion: string | null;
    capacidadMaxima: number;
    habitacionesDisponibles: number;
    noches: number;
    precioEstancia: number;
    precioNocheMinimo: number;
    precioNocheMaximo: number;
}

export type Seleccion = Record<number, number[]>;