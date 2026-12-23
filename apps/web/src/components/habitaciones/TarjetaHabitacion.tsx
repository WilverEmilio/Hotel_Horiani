import { useState } from "react";
import DetalleHabitacion from "./DetalleHabitacion";
import { formatoQuetzales, type TipoHabitacion } from "../../lib/api";

interface Props {
  tipo: TipoHabitacion;
  slugHotel: string;
}


export default function TarjetaHabitacion({ tipo, slugHotel}: Props) {
  const foto = tipo.imagenes[0];
  const personas = tipo.capacidadMaxima === 1 ? "persona" : "personas";
  const [detalle, setDetalle] = useState(false);

  return (
    <article className="flex h-full flex-col overflow-hidden rounded-tarjeta border border-borde bg-superficie transition duration-500 ease-suave hover:shadow-elevada">
      <div className="group relative aspect-[4/3] overflow-hidden bg-arena-100">
        {foto ? (
          <img
            src={foto.url}
            alt={foto.textoAlternativo ?? tipo.nombre}
            loading="lazy"
            className="size-full object-cover transition duration-700 ease-suave group-hover:scale-105"
          />
        ) : (
          <div className="grid size-full place-items-center text-arena-400">
            <i className="ti ti-bed text-6xl" aria-hidden="true" />
          </div>
        )}
        <p className="absolute bottom-4 left-4 flex items-center gap-1.5 rounded-boton bg-marino-950/75 px-3 py-1 text-sm text-white">
          <i className="ti ti-users" aria-hidden="true" />
          Hasta {tipo.capacidadMaxima} {personas}
        </p>
      </div>

      <div className="flex flex-1 flex-col gap-5 p-6">
        <div className="flex items-baseline justify-between gap-4">
          <h3 className="text-2xl text-marino-900">{tipo.nombre}</h3>
          <p className="whitespace-nowrap text-right">
            <span className="font-display text-2xl text-marino-700">{formatoQuetzales(tipo.precioBase)}</span>
            <span className="block text-xs text-texto-suave">por noche</span>
          </p>
        </div>

        {tipo.descripcion && <p className="text-texto-suave">{tipo.descripcion}</p>}

        <ul className="mt-auto flex flex-wrap gap-2">
          {tipo.servicios.map((s) => (
            <li
              key={s.idServicio}
              className="flex items-center gap-1.5 rounded-boton bg-arena-100 px-3 py-1 text-sm text-arena-800"
            >
              <i className={`ti ${s.icono ?? "ti-check"} text-marino-700`} aria-hidden="true" />
              {s.nombre}
            </li>
          ))}
        </ul>
                <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setDetalle(true)}
            className="rounded-boton border border-marino-200 py-3 font-medium text-marino-800 transition duration-300 ease-suave
                       hover:border-marino-700 hover:bg-marino-50"
          >
            Ver detalle
          </button>
          <a
            href={`/reservar?hotel=${slugHotel}`}
            className="rounded-boton bg-primario py-3 text-center font-medium text-white transition duration-300 ease-suave hover:bg-primario-hover"
          >
            Reservar
          </a>
        </div>
      </div>
      <DetalleHabitacion tipo={tipo} slugHotel={slugHotel} abierto={detalle} alCerrar={() => setDetalle(false)} />
    </article>
  );
}