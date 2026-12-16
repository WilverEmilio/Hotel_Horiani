import { useEffect, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { URL_API } from "../../lib/api";
import { esFecha, fechaCorta, hoy, sumarDias } from "../../lib/fechas";
import ListaDisponibles from "./ListaDisponible";
import PasoFechas from "./PasoFechas";
import type { Busqueda, Disponible, HotelReserva } from "./tipos";

interface Props {
  hoteles: HotelReserva[];
}

const PASOS = ["Fechas", "Habitaciones", "Confirmar"];


function busquedaDesdeUrl(hoteles: HotelReserva[]): { busqueda: Busqueda; completa: boolean } {
  const q = new URLSearchParams(window.location.search);
  const hotel = hoteles.find((h) => h.slug === q.get("hotel"));
  const entrada = esFecha(q.get("entrada")) && q.get("entrada")! >= hoy() ? q.get("entrada")! : sumarDias(hoy(), 1);
  const salida = esFecha(q.get("salida")) && q.get("salida")! > entrada ? q.get("salida")! : sumarDias(entrada, 1);
  const huespedes = Math.min(Math.max(Number(q.get("huespedes")) || 2, 1), 20);
  return {
    busqueda: { idHotel: hotel?.idHotel ?? 0, entrada, salida, huespedes },
    completa: !!hotel && q.has("entrada") && q.has("salida"),
  };
}

function guardarEnUrl(b: Busqueda, hoteles: HotelReserva[]) {
  const url = new URL(window.location.href);
  url.searchParams.set("hotel", hoteles.find((h) => h.idHotel === b.idHotel)?.slug ?? "");
  url.searchParams.set("entrada", b.entrada);
  url.searchParams.set("salida", b.salida);
  url.searchParams.set("huespedes", String(b.huespedes));
  window.history.replaceState(null, "", url);
}

export default function FlujoReserva({ hoteles }: Props) {
  const [busqueda, setBusqueda] = useState<Busqueda | null>(null);
  const [inicial, setInicial] = useState<Busqueda | null>(null);
  const [disponibles, setDisponibles] = useState<Disponible[] | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const resultados = useRef<HTMLDivElement>(null);

  const buscar = async (b: Busqueda) => {
    setBuscando(true);
    setError(null);
    guardarEnUrl(b, hoteles);
    try {
      const q = new URLSearchParams({ fechaEntrada: b.entrada, fechaSalida: b.salida, huespedes: "1" });
      const r = await fetch(`${URL_API}/api/v1/publico/hoteles/${b.idHotel}/disponibilidad?${q}`, {
        signal: AbortSignal.timeout(20_000),
      });
      const cuerpo = await r.json().catch(() => null);
      if (!r.ok) {
        setDisponibles(null);
        setError(cuerpo?.mensaje ?? "No se pudo consultar la disponibilidad. Intente de nuevo.");
        return;
      }
      setBusqueda(b);
      setDisponibles(cuerpo.datos as Disponible[]);
      requestAnimationFrame(() => resultados.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch {
      setError("No se pudo conectar con el servidor. Revise su conexión e intente de nuevo.");
    } finally {
      setBuscando(false);
    }
  };

  useEffect(() => {
    const { busqueda: b, completa } = busquedaDesdeUrl(hoteles);
    setInicial(b);
    if (completa) buscar(b);
  }, []);

  const pasoActual = disponibles ? 1 : 0;
  const hotel = hoteles.find((h) => h.idHotel === busqueda?.idHotel);

  return (
    <MotionConfig reducedMotion="user">
      <ol className="mb-10 flex items-center gap-2 sm:gap-4" aria-label="Pasos de la reservación">
        {PASOS.map((nombre, i) => {
          const estado = i < pasoActual ? "hecho" : i === pasoActual ? "actual" : "pendiente";
          return (
            <li key={nombre} className="flex flex-1 items-center gap-2 sm:gap-3" aria-current={estado === "actual" ? "step" : undefined}>
              <span
                className={`relative grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold transition-colors ${
                  estado === "pendiente" ? "bg-arena-100 text-texto-suave" : "text-white"
                }`}
              >
                {estado !== "pendiente" && (
                  <motion.span
                    layoutId={estado === "actual" ? "paso-actual" : undefined}
                    className={`absolute inset-0 rounded-full ${estado === "actual" ? "bg-marino-800" : "bg-exito"}`}
                  />
                )}
                <span className="relative">{estado === "hecho" ? <i className="ti ti-check" aria-hidden="true" /> : i + 1}</span>
              </span>
              <span className={`hidden text-sm font-medium sm:block ${estado === "pendiente" ? "text-texto-suave" : "text-marino-900"}`}>
                {nombre}
              </span>
              {i < PASOS.length - 1 && <span className="h-px flex-1 bg-borde" aria-hidden="true" />}
            </li>
          );
        })}
      </ol>

      <div className="rounded-tarjeta bg-superficie p-6 shadow-suave md:p-8">
        {inicial ? (
          <PasoFechas hoteles={hoteles} inicial={inicial} buscando={buscando} alBuscar={buscar} />
        ) : (
          <div className="h-[84px] animate-pulse rounded-[0.875rem] bg-arena-100" aria-hidden="true" />
        )}
      </div>

      <AnimatePresence>
        {error && (
          <motion.p
            role="alert"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mt-6 flex items-start gap-2 rounded-boton bg-error/10 px-5 py-3 text-error"
          >
            <i className="ti ti-alert-circle mt-0.5" aria-hidden="true" />
            {error}
          </motion.p>
        )}
      </AnimatePresence>

      <div ref={resultados} className="scroll-mt-nav">
        {disponibles && busqueda && hotel && (
          <section className="mt-12" aria-live="polite">
            <header className="mb-6">
              <h2 className="text-3xl text-marino-900">Habitaciones en {hotel.nombre}</h2>
              <p className="mt-1 text-texto-suave">
                {fechaCorta(busqueda.entrada)} → {fechaCorta(busqueda.salida)} · {busqueda.huespedes}{" "}
                {busqueda.huespedes === 1 ? "huésped" : "huéspedes"}
              </p>
            </header>
            <ListaDisponibles disponibles={disponibles} tipos={hotel.tipos} huespedes={busqueda.huespedes} />
          </section>
        )}
      </div>
    </MotionConfig>
  );
}