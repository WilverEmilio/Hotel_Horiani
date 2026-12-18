import { AnimatePresence, motion } from "motion/react";
import Contador from "./Contador";

interface Props {
  habitaciones: number[];
  disponibles: number;
  capacidad: number;
  faltantes: number;
  alCambiar: (habitaciones: number[]) => void;
}

export default function EleccionHabitaciones({ habitaciones, disponibles, capacidad, faltantes, alCambiar }: Props) {
  const cambiarCantidad = (cantidad: number) => {
    if (cantidad > habitaciones.length) {
      const nuevos = Math.min(Math.max(faltantes, 1), capacidad);
      alCambiar([...habitaciones, nuevos]);
    } else {
      alCambiar(habitaciones.slice(0, cantidad));
    }
  };

  const cambiarHuespedes = (indice: number, valor: number) =>
    alCambiar(habitaciones.map((h, i) => (i === indice ? valor : h)));

  return (
    <div className="border-t border-borde pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="font-medium text-marino-900">Habitaciones</span>
        <Contador
          valor={habitaciones.length}
          minimo={0}
          maximo={disponibles}
          nombre="habitación"
          alCambiar={cambiarCantidad}
        />
      </div>

      <AnimatePresence initial={false}>
        {habitaciones.map((huespedes, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25 }}
            className="overflow-hidden"
          >
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-[0.875rem] bg-arena-100/70 px-4 py-2.5">
              <span className="flex items-center gap-2 text-sm text-texto">
                <i className="ti ti-bed text-marino-700" aria-hidden="true" />
                Habitación {i + 1} · huéspedes
              </span>
              <Contador
                valor={huespedes}
                minimo={1}
                maximo={capacidad}
                nombre={`huésped en la habitación ${i + 1}`}
                alCambiar={(v) => cambiarHuespedes(i, v)}
              />
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}