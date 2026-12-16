import { useState, type SubmitEvent } from "react";
import { hoy, noches, sumarDias } from "../../lib/fechas";
import type { Busqueda, HotelReserva } from "./tipos";

const MAX_NOCHES = 30;
const MAX_DIAS_ANTICIPACION = 365;

interface Props {
  hoteles: HotelReserva[];
  inicial: Busqueda;
  buscando: boolean;
  alBuscar: (b: Busqueda) => void;
}

export default function PasoFechas({ hoteles, inicial, buscando, alBuscar }: Props) {
  const [b, setB] = useState(inicial);
  const minimoEntrada = hoy();
  const maximoEntrada = sumarDias(minimoEntrada, MAX_DIAS_ANTICIPACION);
  const totalNoches = noches(b.entrada, b.salida);

  const cambiarEntrada = (entrada: string) => {
    const salida = b.salida <= entrada ? sumarDias(entrada, 1) : b.salida;
    setB({ ...b, entrada, salida });
  };

  const enviar = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    alBuscar(b);
  };

  const etiqueta = "mb-1.5 block text-sm font-medium text-marino-900";
  const control =
    "w-full rounded-[0.875rem] border-[1.5px] border-borde bg-superficie px-4 py-3 text-texto transition " +
    "focus:border-marino-600 focus:outline-none focus:ring-[3px] focus:ring-marino-600/15";

  return (
    <form onSubmit={enviar} className="grid gap-5 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_0.8fr_auto] lg:items-end">
      <div className="md:col-span-2 lg:col-span-1">
        <label htmlFor="r-hotel" className={etiqueta}>Hotel</label>
        <select
          id="r-hotel"
          required
          value={b.idHotel || ""}
          onChange={(e) => setB({ ...b, idHotel: Number(e.target.value) })}
          className={control}
        >
          <option value="" disabled>Elija el hotel</option>
          {hoteles.map((h) => (
            <option key={h.idHotel} value={h.idHotel}>{h.nombre} · {h.ciudad}</option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="r-entrada" className={etiqueta}>Entrada</label>
        <input
          id="r-entrada"
          type="date"
          required
          min={minimoEntrada}
          max={maximoEntrada}
          value={b.entrada}
          onChange={(e) => cambiarEntrada(e.target.value)}
          className={control}
        />
      </div>

      <div>
        <label htmlFor="r-salida" className={etiqueta}>
          Salida {totalNoches > 0 && <span className="font-normal text-texto-suave">· {totalNoches} {totalNoches === 1 ? "noche" : "noches"}</span>}
        </label>
        <input
          id="r-salida"
          type="date"
          required
          min={sumarDias(b.entrada, 1)}
          max={sumarDias(b.entrada, MAX_NOCHES)}
          value={b.salida}
          onChange={(e) => setB({ ...b, salida: e.target.value })}
          className={control}
        />
      </div>

      <div>
        <label htmlFor="r-huespedes" className={etiqueta}>Huéspedes</label>
        <input
          id="r-huespedes"
          type="number"
          required
          min={1}
          max={20}
          value={b.huespedes}
          onChange={(e) => setB({ ...b, huespedes: Number(e.target.value) })}
          className={control}
        />
      </div>

      <button
        type="submit"
        disabled={buscando}
        className="inline-flex items-center justify-center gap-2 rounded-boton bg-acento px-7 py-3.5 font-semibold text-marino-950
                   transition duration-300 ease-suave hover:bg-acento-hover disabled:cursor-wait disabled:opacity-70
                   md:col-span-2 lg:col-span-1"
      >
        <i className={`ti ${buscando ? "ti-loader-2 animate-spin" : "ti-search"}`} aria-hidden="true" />
        {buscando ? "Buscando…" : "Ver disponibilidad"}
      </button>
    </form>
  );
}