import { useEffect, useState } from "react";
import { BlurFade } from "../ui/BlurFade";
import { formatoQuetzales } from "../../lib/api";
import { fechaCorta } from "../../lib/fechas";
import { horaGuatemala, puedePagar, type Pagina, type ReservacionResumen } from "../../lib/reservaciones";
import { ErrorSesion, cerrarSesion, pedir, recuperarSesion, type Perfil, alCambiarSesion} from "../../lib/sesion";
import PasoCuenta from "../reservar/PasoCuenta";
import EstadoReservacion from "./EstadoReservacion";

const POR_PAGINA = 10;

export default function MisReservaciones() {
  const [perfil, setPerfil] = useState<Perfil | null | undefined>(undefined);
  const [reservaciones, setReservaciones] = useState<ReservacionResumen[] | null>(null);
  const [total, setTotal] = useState(0);
  const [pagina, setPagina] = useState(1);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    recuperarSesion().then(setPerfil);

    return alCambiarSesion(setPerfil);
  }, []);

  const cargar = async (numero: number) => {
    setCargando(true);
    setError(null);
    try {
      const q = new URLSearchParams({ pagina: String(numero), registrosPorPagina: String(POR_PAGINA) });
      const datos = await pedir<Pagina<ReservacionResumen>>(`/reservaciones/mias?${q}`);
      setReservaciones((actuales) => (numero === 1 ? datos.items : [...(actuales ?? []), ...datos.items]));
      setTotal(datos.totalRegistros);
      setPagina(numero);
    } catch (err) {
      setError(err instanceof ErrorSesion ? err.message : "No se pudo conectar con el servidor. Intente de nuevo.");
    } finally {
      setCargando(false);
    }
  };

  const esCliente = perfil?.idCliente != null;

  useEffect(() => {
    if (esCliente) cargar(1);
    else setReservaciones(null);
  }, [esCliente]);

  if (perfil === undefined) {
    return <div className="h-40 animate-pulse rounded-tarjeta bg-arena-100" aria-hidden="true" />;
  }

  if (!esCliente) {
    return (
      <div className="rounded-tarjeta bg-superficie p-6 shadow-suave md:p-8">
        <PasoCuenta
          alCambiar={setPerfil}
          invitacion="Entre con su cuenta para ver y pagar sus reservaciones."
          avisoPersonal="Esta página es para clientes. Las reservaciones de los huéspedes se consultan en el panel administrativo."
        />
      </div>
    );
  }

  const nombre = [perfil.nombres, perfil.apellidos].filter(Boolean).join(" ");

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-lg text-texto">
          Hola, <strong className="text-marino-900">{nombre || perfil.correo}</strong>
        </p>
        <div className="flex items-center gap-5">
          <a href="/reservar" className="text-sm font-medium text-marino-700 underline-offset-4 hover:underline">
            Nueva reservación
          </a>
          <button
            type="button"
            onClick={() => cerrarSesion().then(() => setPerfil(null))}
            className="text-sm font-medium text-texto-suave underline-offset-4 hover:text-marino-800 hover:underline"
          >
            Cerrar sesión
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="flex items-start gap-2 rounded-boton bg-error/10 px-5 py-3 text-error">
          <i className="ti ti-alert-circle mt-0.5" aria-hidden="true" />
          {error}
        </p>
      )}

      {reservaciones === null ? (
        <div className="grid gap-4" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-tarjeta bg-arena-100" />
          ))}
        </div>
      ) : reservaciones.length === 0 ? (
        <div className="rounded-tarjeta bg-superficie p-10 text-center shadow-suave">
          <i className="ti ti-calendar-plus text-5xl text-arena-400" aria-hidden="true" />
          <h2 className="mt-4 text-2xl text-marino-900">Aún no tiene reservaciones</h2>
          <p className="mt-2 text-texto-suave">Cuando reserve, aquí podrá ver su estadía y pagar el anticipo.</p>
          <a href="/reservar" className="mt-6 inline-flex rounded-boton bg-acento px-7 py-3 font-semibold text-marino-950 hover:bg-acento-hover">
            Reservar ahora
          </a>
        </div>
      ) : (
        <ul className="grid gap-4">
          {reservaciones.map((r, i) => (
            <li key={r.idReservacion}>
              <BlurFade delay={Math.min(i % POR_PAGINA, 6) * 0.05} offset={8} inView>
                <a
                  href={`/mis-reservaciones/detalle?id=${r.idReservacion}`}
                  className="group grid gap-4 rounded-tarjeta border border-borde bg-superficie p-5 shadow-suave transition
                             hover:border-marino-700 md:grid-cols-[1fr_auto] md:items-center md:p-6"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-mono text-sm text-texto-suave">{r.codigo}</span>
                      <EstadoReservacion estado={r.estado} />
                    </div>
                    <h2 className="mt-2 text-2xl text-marino-900">{r.hotel}</h2>
                    <p className="mt-1 text-texto-suave">
                      {fechaCorta(r.fechaEntrada)} → {fechaCorta(r.fechaSalida)} · {r.habitaciones}{" "}
                      {r.habitaciones === 1 ? "habitación" : "habitaciones"}
                    </p>
                    {puedePagar(r) ? (
                      <p className="mt-2 flex items-center gap-1.5 text-sm font-medium text-dorado-700">
                        <i className="ti ti-alert-triangle" aria-hidden="true" />
                        Pague el anticipo de {formatoQuetzales(r.montoAnticipo)} antes de las {horaGuatemala(r.expiraEn!)}
                      </p>
                    ) : (
                      r.estado === "pendiente_pago" && (
                        <p className="mt-2 text-sm text-texto-suave">
                          Venció el plazo para pagar; las habitaciones se liberarán en unos minutos.
                        </p>
                      )
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-6 md:justify-end">
                    <p className="text-right">
                      <span className="block text-sm text-texto-suave">Total</span>
                      <span className="font-display text-2xl text-marino-900">{formatoQuetzales(r.total)}</span>
                    </p>
                    <i className="ti ti-chevron-right text-2xl text-texto-suave transition group-hover:translate-x-1 group-hover:text-marino-700" aria-hidden="true" />
                  </div>
                </a>
              </BlurFade>
            </li>
          ))}
        </ul>
      )}

      {reservaciones && reservaciones.length < total && (
        <button
          type="button"
          onClick={() => cargar(pagina + 1)}
          disabled={cargando}
          className="justify-self-center rounded-boton border-[1.5px] border-marino-800 px-6 py-3 font-semibold text-marino-800
                     transition hover:bg-marino-800 hover:text-white disabled:cursor-wait disabled:opacity-60"
        >
          {cargando ? "Cargando…" : `Ver más (${total - reservaciones.length})`}
        </button>
      )}
    </div>
  );
}