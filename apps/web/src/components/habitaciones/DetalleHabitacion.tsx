import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { formatoQuetzales, type TipoHabitacion } from "../../lib/api";

interface Props {
  tipo: TipoHabitacion;
  abierto: boolean;
  alCerrar: () => void;
  slugHotel: string;
}

export default function DetalleHabitacion({ tipo, slugHotel, abierto, alCerrar }: Props) {
  const ventana = useRef<HTMLDialogElement>(null);
  const [foto, setFoto] = useState(0);
  const fotos = tipo.imagenes;
  const total = fotos.length;

  useEffect(() => {
    const d = ventana.current;
    if (!d) return;
    if (abierto && !d.open) {
      setFoto(0);
      d.showModal();
      document.documentElement.style.overflow = "hidden";
    } else if (!abierto && d.open) {
      d.close();
    }
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, [abierto]);

  const anterior = () => setFoto((i) => (i - 1 + total) % total);
  const siguiente = () => setFoto((i) => (i + 1) % total);

  const alTeclear = (e: React.KeyboardEvent<HTMLDialogElement>) => {
    if (total < 2) return;
    if (e.key === "ArrowLeft") anterior();
    else if (e.key === "ArrowRight") siguiente();
  };

  const personas = tipo.capacidadMaxima === 1 ? "persona" : "personas";
  const idTitulo = `detalle-${tipo.idTipoHabitacion}`;

  return (
    <dialog
      ref={ventana}
      aria-labelledby={idTitulo}
      onClose={() => {
        document.documentElement.style.overflow = "";
        alCerrar();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
      onKeyDown={alTeclear}
      className="m-auto max-h-[92dvh] w-[min(56rem,calc(100%-2rem))] overflow-hidden rounded-tarjeta bg-superficie p-0 text-texto shadow-elevada
                 backdrop:bg-marino-950/75"
    >
      {abierto && (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="flex max-h-[92dvh] flex-col overflow-y-auto"
        >
          <div className="relative aspect-[16/9] max-h-[55dvh] w-full shrink-0 overflow-hidden bg-marino-950">
            {total > 0 ? (
              <AnimatePresence initial={false}>
                <motion.img
                  key={foto}
                  src={fotos[foto].url}
                  alt={fotos[foto].textoAlternativo ?? `${tipo.nombre}, foto ${foto + 1}`}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.35 }}
                  className="absolute inset-0 size-full object-cover"
                  draggable={false}
                />
              </AnimatePresence>
            ) : (
              <div className="grid size-full place-items-center text-white/40">
                <i className="ti ti-bed text-7xl" aria-hidden="true" />
              </div>
            )}

            <button
              type="button"
              onClick={() => ventana.current?.close()}
              aria-label="Cerrar"
              className="absolute top-4 right-4 z-10 grid size-11 place-items-center rounded-full bg-white/90 text-xl text-marino-900
                         transition hover:bg-white"
            >
              <i className="ti ti-x" aria-hidden="true" />
            </button>

            {total > 1 && (
              <>
                <button
                  type="button"
                  onClick={anterior}
                  aria-label="Foto anterior"
                  className="absolute top-1/2 left-4 z-10 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-xl
                             text-marino-900 transition hover:bg-white"
                >
                  <i className="ti ti-chevron-left" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={siguiente}
                  aria-label="Foto siguiente"
                  className="absolute top-1/2 right-4 z-10 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-xl
                             text-marino-900 transition hover:bg-white"
                >
                  <i className="ti ti-chevron-right" aria-hidden="true" />
                </button>
                <p className="absolute bottom-4 left-4 z-10 rounded-boton bg-marino-950/75 px-3 py-1 text-sm text-white" aria-live="polite">
                  {foto + 1} / {total}
                </p>
              </>
            )}
          </div>

          {total > 1 && (
            <div className="flex shrink-0 gap-2 overflow-x-auto px-6 pt-4 [scrollbar-width:none]">
              {fotos.map((f, i) => (
                <button
                  key={f.url + i}
                  type="button"
                  onClick={() => setFoto(i)}
                  aria-label={`Ver foto ${i + 1}`}
                  aria-current={i === foto ? "true" : undefined}
                  className={`h-16 w-24 shrink-0 overflow-hidden rounded-lg border-2 transition ${
                    i === foto ? "border-acento" : "border-transparent opacity-60 hover:opacity-100"
                  }`}
                >
                  <img src={f.url} alt="" className="size-full object-cover" draggable={false} />
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-col gap-6 p-6 md:p-8">
            <div className="flex flex-wrap items-baseline justify-between gap-4">
              <div>
                <h2 id={idTitulo} className="text-3xl text-marino-900 md:text-4xl">
                  {tipo.nombre}
                </h2>
                <p className="mt-1 flex items-center gap-1.5 text-texto-suave">
                  <i className="ti ti-users" aria-hidden="true" />
                  Hasta {tipo.capacidadMaxima} {personas}
                </p>
              </div>
              <p className="text-right">
                <span className="font-display text-3xl text-marino-700">{formatoQuetzales(tipo.precioBase)}</span>
                <span className="block text-sm text-texto-suave">por noche</span>
              </p>
            </div>

            {tipo.descripcion && <p className="text-lg text-texto-suave">{tipo.descripcion}</p>}

            {tipo.servicios.length > 0 && (
              <div>
                <h3 className="mb-3 font-sans text-sm font-semibold uppercase tracking-[0.2em] text-dorado-700">Servicios incluidos</h3>
                <ul className="grid gap-3 sm:grid-cols-2">
                  {tipo.servicios.map((s) => (
                    <li key={s.idServicio} className="flex items-center gap-3">
                      <span className="grid size-9 place-items-center rounded-full bg-arena-100 text-marino-700">
                        <i className={`ti ${s.icono ?? "ti-check"}`} aria-hidden="true" />
                      </span>
                      {s.nombre}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <a
              href={`/reservar?hotel=${slugHotel}`}
              className="rounded-boton bg-acento py-3.5 text-center font-semibold text-marino-950 transition duration-300 ease-suave
                         hover:bg-acento-hover"
            >
              Reservar esta habitación
            </a>
          </div>
        </motion.div>
      )}
    </dialog>
  );
}