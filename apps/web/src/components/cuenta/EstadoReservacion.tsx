import { ESTADOS, type EstadoReservacion as Estado } from "../../lib/reservaciones";

export default function EstadoReservacion({estado}: {estado: Estado}) {
    const e = ESTADOS[estado] ?? {
        texto: estado,
        clase: "bg-arena-200 text-arena-800"
    }
    return (
    <span className={`inline-flex items-center gap-1.5 rounded-boton px-3 py-1 text-sm font-medium ${e.clase}`}>
      <i className={`ti ${e.icono}`} aria-hidden="true" />
      {e.texto}
    </span>
    );
}