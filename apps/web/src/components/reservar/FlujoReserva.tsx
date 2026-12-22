import { useEffect, useRef, useState, type CSSProperties } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { URL_API } from "../../lib/api";
import { esFecha, fechaCorta, hoy, sumarDias } from "../../lib/fechas";
import Stepper, { Step } from "../ui/Stepper";
import ListaDisponibles from "./ListaDisponible";
import PasoFechas from "./PasoFechas";
import ResumenReserva from "./ResumenReserva";
import type { Perfil } from "../../lib/sesion";
import PasoCuenta from "./PasoCuenta";
import type { Busqueda, Disponible, HotelReserva, Seleccion } from "./tipos";
import PasoConfirmar from "./PasoConfirmar";


interface Props {
  hoteles: HotelReserva[];
}

/** Colores del Stepper de React Bits con la paleta del sitio (marino y arena). */
const TEMA_STEPPER = {
  "--stepper-frame": "#ffffff",
  "--stepper-frame-edge": "var(--color-arena-200)",
  "--stepper-frame-highlight": "#ffffff",
  "--stepper-frame-shadow": "0 24px 48px -28px rgb(18 40 80 / 0.35), 0 6px 16px -10px rgb(18 40 80 / 0.15)",
  "--stepper-well": "var(--color-arena-100)",
  "--stepper-tile": "#ffffff",
  "--stepper-tile-edge": "var(--color-arena-200)",
  "--stepper-ink": "var(--color-marino-900)",
  "--stepper-muted": "var(--color-arena-600)",
  "--stepper-faint": "var(--color-arena-300)",
  "--stepper-hover-fill": "rgb(18 40 80 / 0.04)",
} as CSSProperties;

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
  const [paso, setPaso] = useState(1);
  const [busqueda, setBusqueda] = useState<Busqueda | null>(null);
  const [inicial, setInicial] = useState<Busqueda | null>(null);
  const [disponibles, setDisponibles] = useState<Disponible[] | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [seleccion, setSeleccion] = useState<Seleccion>({});
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const inicio = useRef<HTMLDivElement>(null);

  // Cambia de paso y, si el inicio del flujo quedó arriba de la pantalla, sube hasta él.
  const irAPaso = (n: number) => {
    setPaso(n);
    requestAnimationFrame(() => {
      const arriba = inicio.current?.getBoundingClientRect().top ?? 0;
      if (arriba < 0) inicio.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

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
        setError(cuerpo?.mensaje ?? "No se pudo consultar la disponibilidad. Intente de nuevo.");
        return;
      }
      setInicial(b); // al volver al paso 1, el formulario conserva lo que se buscó
      setBusqueda(b);
      setDisponibles(cuerpo.datos as Disponible[]);
      setSeleccion({});
      irAPaso(2);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hotel = hoteles.find((h) => h.idHotel === busqueda?.idHotel);

  const asignados = Object.values(seleccion).flat().reduce((s, n) => s + n, 0);

  const cambiarSeleccion = (idTipoHabitacion: number, habitaciones: number[]) =>
    setSeleccion((actual) => {
      const nueva = { ...actual };
      if (habitaciones.length) nueva[idTipoHabitacion] = habitaciones;
      else delete nueva[idTipoHabitacion];
      return nueva;
    });

  if (!inicial) {
    return <div className="h-64 animate-pulse rounded-tarjeta bg-arena-100" aria-hidden="true" />;
  }

  return (
    <MotionConfig reducedMotion="user">
      <div ref={inicio} className="scroll-mt-nav">
        <Stepper
          step={paso}
          onStepChange={irAPaso}
          linear
          showFooter={false}
          theme="light"
          accentColor="#152e56"
          width="100%"
          radius={20}
          style={TEMA_STEPPER}
        >
          <Step title="Fechas">
            <div className="p-2 md:p-4">
              <PasoFechas hoteles={hoteles} inicial={inicial} buscando={buscando} alBuscar={buscar} />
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
            </div>
          </Step>

          <Step title="Habitaciones">
            {disponibles && busqueda && hotel && (
              <section className="p-2 md:p-4">
                <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <h2 className="text-3xl text-marino-900">Habitaciones en {hotel.nombre}</h2>
                    <p className="mt-1 text-texto-suave">
                      {fechaCorta(busqueda.entrada)} → {fechaCorta(busqueda.salida)} · {busqueda.huespedes}{" "}
                      {busqueda.huespedes === 1 ? "huésped" : "huéspedes"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => irAPaso(1)}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-marino-700 underline-offset-4 hover:underline"
                  >
                    <i className="ti ti-pencil" aria-hidden="true" />
                    Cambiar búsqueda
                  </button>
                </header>
                <ListaDisponibles
                  disponibles={disponibles}
                  tipos={hotel.tipos}
                  huespedes={busqueda.huespedes}
                  seleccion={seleccion}
                  faltantes={busqueda.huespedes - asignados}
                  alCambiar={cambiarSeleccion}
                />
                <ResumenReserva
                  disponibles={disponibles}
                  seleccion={seleccion}
                  buscados={busqueda.huespedes}
                  asignados={asignados}
                  porcentajeAnticipo={hotel.porcentajeAnticipo}
                  alContinuar={() => irAPaso(3)}
                />
              </section>
            )}
          </Step>

          <Step title="Confirmar">
          <section className="grid gap-8 p-2 md:p-4">
            <div>
              <h2 className="mb-4 text-3xl text-marino-900">Su cuenta</h2>
              <PasoCuenta alCambiar={setPerfil} />
            </div>
            {perfil?.idCliente != null && disponibles && busqueda && hotel && (
              <PasoConfirmar hotel={hotel} busqueda={busqueda} disponibles={disponibles} seleccion={seleccion} />
            )}
          </section>
          </Step>
        </Stepper>
      </div>
    </MotionConfig>
  );
}