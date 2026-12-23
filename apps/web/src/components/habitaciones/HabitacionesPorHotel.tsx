import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import TarjetaHabitacion from "./TarjetaHabitacion";
import type { Hotel, TipoHabitacion } from "../../lib/api";

export interface GrupoHabitaciones {
  hotel: Pick<Hotel, "idHotel" | "nombre" | "slug" | "ciudad">;
  tipos: TipoHabitacion[];
}

interface Props {
  grupos: GrupoHabitaciones[];
}

export default function HabitacionesPorHotel({ grupos }: Props) {
  const [activo, setActivo] = useState(0);
  const pestanas = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    const slug = new URLSearchParams(window.location.search).get("hotel");
    const i = grupos.findIndex((g) => g.hotel.slug === slug);
    if (i > 0) setActivo(i);
  }, [grupos]);

  const elegir = (i: number, enfocar = false) => {
    setActivo(i);
    const url = new URL(window.location.href);
    url.searchParams.set("hotel", grupos[i].hotel.slug);
    window.history.replaceState(null, "", url);
    if (enfocar) pestanas.current[i]?.focus();
  };

  const alTeclear = (e: KeyboardEvent<HTMLButtonElement>) => {
    const total = grupos.length;
    if (e.key === "ArrowRight") elegir((activo + 1) % total, true);
    else if (e.key === "ArrowLeft") elegir((activo - 1 + total) % total, true);
    else if (e.key === "Home") elegir(0, true);
    else if (e.key === "End") elegir(total - 1, true);
    else return;
    e.preventDefault();
  };

  if (grupos.length === 0) return null;
  const grupo = grupos[activo];

  return (
    <MotionConfig reducedMotion="user">
      <div
        role="tablist"
        aria-label="Elija un hotel"
        className="mb-12 flex gap-2 overflow-x-auto border-b border-borde [scrollbar-width:none]"
      >
        {grupos.map((g, i) => {
          const seleccionada = i === activo;
          return (
            <button
              key={g.hotel.idHotel}
              ref={(el) => {
                pestanas.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`pestana-${g.hotel.slug}`}
              aria-selected={seleccionada}
              aria-controls="panel-habitaciones"
              tabIndex={seleccionada ? 0 : -1}
              onClick={() => elegir(i)}
              onKeyDown={alTeclear}
              className={`relative shrink-0 px-5 pt-2 pb-4 text-left transition-colors duration-300 ${
                seleccionada ? "text-marino-900" : "text-texto-suave hover:text-marino-700"
              }`}
            >
              <span className="block font-medium whitespace-nowrap">{g.hotel.nombre}</span>
              <span className="block text-sm text-texto-suave">{g.hotel.ciudad}</span>
              {seleccionada && (
                <motion.span
                  layoutId="indicador-hotel"
                  className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-acento"
                  transition={{ type: "spring", stiffness: 380, damping: 32 }}
                />
              )}
            </button>
          );
        })}
      </div>

      <div id="panel-habitaciones" role="tabpanel" aria-labelledby={`pestana-${grupo.hotel.slug}`}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.ul
            key={grupo.hotel.idHotel}
            className="grid gap-8 md:grid-cols-2 lg:grid-cols-3"
            initial="oculto"
            animate="visible"
            exit="saliendo"
            variants={{
              oculto: {},
              visible: { transition: { staggerChildren: 0.08 } },
              saliendo: { opacity: 0, transition: { duration: 0.15 } },
            }}
          >
            {grupo.tipos.length === 0 ? (
              <li className="col-span-full py-16 text-center text-texto-suave">
                Este hotel todavía no tiene habitaciones publicadas.
              </li>
            ) : (
              grupo.tipos.map((t) => (
                <motion.li
                  key={t.idTipoHabitacion}
                  variants={{
                    oculto: { opacity: 0, y: 24 },
                    visible: { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] } },
                  }}
                >
                  <TarjetaHabitacion tipo={t} slugHotel={grupo.hotel.slug} />
                </motion.li>
              ))
            )}
          </motion.ul>
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}