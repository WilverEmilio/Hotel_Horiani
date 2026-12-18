import { formatoQuetzales, type TipoHabitacion } from "../../lib/api";
import { BlurFade } from "../ui/BlurFade";
import { MagicCard } from "../ui/MagicCard";
import EleccionHabitaciones from "./EleccionHabitaciones";
import type { Disponible, Seleccion } from "./tipos";


interface Props {
  disponibles: Disponible[];
  tipos: TipoHabitacion[];
  huespedes: number;
  seleccion: Seleccion;
  faltantes: number;
  alCambiar: (idTipoHabitacion: number, habitaciones: number[]) => void;
}

export default function ListaDisponibles({ disponibles, tipos, huespedes, seleccion, faltantes, alCambiar }: Props) {
  const capacidadTotal = disponibles.reduce((s, d) => s + d.capacidadMaxima * d.habitacionesDisponibles, 0);

  if (disponibles.every((d) => d.habitacionesDisponibles === 0) || capacidadTotal < huespedes) {
    return (
      <div className="rounded-tarjeta border border-borde bg-superficie p-10 text-center">
        <i className="ti ti-calendar-off text-5xl text-arena-400" aria-hidden="true" />
        <h3 className="mt-4 text-2xl text-marino-900">No hay habitaciones suficientes en esas fechas</h3>
        <p className="mt-2 text-texto-suave">Pruebe con otras fechas u otro de nuestros hoteles.</p>
      </div>
    );
  }

  return (
    <ul className="grid gap-6">
      {disponibles.map((d, i) => {
        const tipo = tipos.find((t) => t.idTipoHabitacion === d.idTipoHabitacion);
        const foto = tipo?.imagenes[0];
        const agotada = d.habitacionesDisponibles === 0;
        const elegidas = seleccion[d.idTipoHabitacion] ?? [];
        const personas = d.capacidadMaxima === 1 ? "persona" : "personas";
        return (
          <li key={d.idTipoHabitacion}>
            <BlurFade
              delay={i * 0.08}
              offset={12}
              direction="up"
              inView
              className={`rounded-tarjeta shadow-suave transition-shadow ${elegidas.length ? "ring-2 ring-marino-700" : ""}`}
            >
              <MagicCard
                className="border-borde"
                gradientSize={260}
                gradientColor="#f3efe8"
                gradientOpacity={0.55}
                gradientFrom="#c9a84c"
                gradientTo="#1b3a6b"
              >
                <div className={`grid md:grid-cols-[16rem_1fr] ${agotada ? "opacity-60" : ""}`}>
                  <div className="aspect-[4/3] bg-arena-100 md:aspect-auto">
                    {foto ? (
                      <img
                        src={foto.url}
                        alt={foto.textoAlternativo ?? d.nombre}
                        loading="lazy"
                        className="size-full object-cover"
                      />
                    ) : (
                      <div className="grid size-full min-h-40 place-items-center text-arena-400">
                        <i className="ti ti-bed text-6xl" aria-hidden="true" />
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col gap-4 p-6">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <h3 className="text-2xl text-marino-900">{d.nombre}</h3>
                        <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-texto-suave">
                          <span className="flex items-center gap-1.5">
                            <i className="ti ti-users" aria-hidden="true" />
                            Hasta {d.capacidadMaxima} {personas}
                          </span>
                          <span
                            className={`flex items-center gap-1.5 ${agotada ? "text-error" : d.habitacionesDisponibles <= 2 ? "text-dorado-700" : ""}`}
                          >
                            <i className="ti ti-door" aria-hidden="true" />
                            {agotada
                              ? "Sin habitaciones libres"
                              : `${d.habitacionesDisponibles} ${d.habitacionesDisponibles === 1 ? "libre" : "libres"}`}
                          </span>
                        </p>
                      </div>
                      <p className="text-right">
                        <span className="font-display text-3xl text-marino-700">
                          {formatoQuetzales(d.precioEstancia)}
                        </span>
                        <span className="block text-sm text-texto-suave">
                          {d.noches} {d.noches === 1 ? "noche" : "noches"} · por habitación
                        </span>
                        {d.precioNocheMinimo !== d.precioNocheMaximo && (
                          <span className="block text-xs text-texto-suave">
                            {formatoQuetzales(d.precioNocheMinimo)} a {formatoQuetzales(d.precioNocheMaximo)} por noche
                          </span>
                        )}
                      </p>
                    </div>

                    {d.descripcion && <p className="text-texto-suave">{d.descripcion}</p>}

                    {tipo && tipo.servicios.length > 0 && (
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
                    )}

                    {!agotada && (
                      <EleccionHabitaciones
                        habitaciones={elegidas}
                        disponibles={d.habitacionesDisponibles}
                        capacidad={d.capacidadMaxima}
                        faltantes={faltantes}
                        alCambiar={(h) => alCambiar(d.idTipoHabitacion, h)}
                      />
                    )}
                  </div>
                </div>
              </MagicCard>
            </BlurFade>
          </li>
        );
      })}
    </ul>
  );
}