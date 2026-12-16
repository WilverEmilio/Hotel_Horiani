import { useState, type SubmitEvent } from "react";
import "../../styles/campo.css";
import "./PasoFechas.css";
import { hoy, noches, sumarDias } from "../../lib/fechas";
import CampoHuespedes from "./CampoHuespedes";
import SelectorHotel from "./SelectorHotel";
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
  const [faltaHotel, setFaltaHotel] = useState(false);
  const minimoEntrada = hoy();
  const maximoEntrada = sumarDias(minimoEntrada, MAX_DIAS_ANTICIPACION);
  const totalNoches = noches(b.entrada, b.salida);

  const cambiarEntrada = (entrada: string) => {
    const salida = b.salida <= entrada ? sumarDias(entrada, 1) : b.salida;
    setB({ ...b, entrada, salida });
  };

  const enviar = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!b.idHotel) {
      setFaltaHotel(true);
      e.currentTarget.querySelector<HTMLInputElement>('input[name="r-hotel"]')?.focus();
      return;
    }
    alBuscar(b);
  };

  return (
    <form onSubmit={enviar} className="grid gap-6">
      <div>
        <SelectorHotel
          hoteles={hoteles}
          valor={b.idHotel}
          alCambiar={(idHotel) => {
            setB({ ...b, idHotel });
            setFaltaHotel(false);
          }}
        />
        {faltaHotel && (
          <p role="alert" className="mt-2 flex items-center gap-1.5 text-sm text-error">
            <i className="ti ti-alert-circle" aria-hidden="true" />
            Elija el hotel donde quiere hospedarse.
          </p>
        )}
      </div>

      <div className="grid gap-5 pt-2 md:grid-cols-2 lg:grid-cols-[1fr_1fr_0.8fr_auto] lg:items-start">
        <div className="campo">
          <input
            id="r-entrada"
            type="date"
            required
            min={minimoEntrada}
            max={maximoEntrada}
            value={b.entrada}
            onChange={(e) => cambiarEntrada(e.target.value)}
            className="campo__control"
          />
          <label htmlFor="r-entrada" className="campo__etiqueta">Entrada</label>
        </div>

        <div>
          <div className="campo">
            <input
              id="r-salida"
              type="date"
              required
              min={sumarDias(b.entrada, 1)}
              max={sumarDias(b.entrada, MAX_NOCHES)}
              value={b.salida}
              onChange={(e) => setB({ ...b, salida: e.target.value })}
              aria-describedby="r-noches"
              className="campo__control"
            />
            <label htmlFor="r-salida" className="campo__etiqueta">Salida</label>
          </div>
          {totalNoches > 0 && (
            <p id="r-noches" className="mt-1.5 pl-1 text-sm text-texto-suave">
              {totalNoches} {totalNoches === 1 ? "noche" : "noches"}
            </p>
          )}
        </div>

        <CampoHuespedes valor={b.huespedes} alCambiar={(huespedes) => setB({ ...b, huespedes })} />

        <button
          type="submit"
          disabled={buscando}
          aria-busy={buscando}
          className="inline-flex min-h-14 min-w-[13rem] items-center justify-center gap-2 rounded-boton bg-acento px-7
                     font-semibold text-marino-950 transition duration-300 ease-suave hover:bg-acento-hover
                     disabled:cursor-wait md:col-span-2 lg:col-span-1"
        >
          {buscando ? (
            <>
              <span className="puntos-carga" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
              Buscando
            </>
          ) : (
            <>
              <i className="ti ti-search" aria-hidden="true" />
              Ver disponibilidad
            </>
          )}
        </button>
      </div>
    </form>
  );
}