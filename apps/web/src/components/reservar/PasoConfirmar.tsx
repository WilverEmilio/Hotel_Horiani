import { useMemo, useRef, useState, type SubmitEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { formatoQuetzales } from "../../lib/api";
import { fechaCorta } from "../../lib/fechas";
import { nuevaLlave } from "../../lib/llave";
import { ErrorSesion, pedir } from "../../lib/sesion";
import CampoFlotante from "../ui/CampoFlotante";
import BotonFlecha from "./BotonFlecha";
import { calcularAnticipo } from "./ResumenReserva";
import type { Busqueda, Disponible, HotelReserva, Seleccion } from "./tipos";

interface Props {
  hotel: HotelReserva;
  busqueda: Busqueda;
  disponibles: Disponible[];
  seleccion: Seleccion;
}

interface Cupon {
  codigo: string;
  descripcion: string | null;
  subtotal: number;
  descuento: number;
  total: number;
}

interface ReservacionCreada {
  idReservacion: number;
  codigo: string;
  total: number;
  montoAnticipo: number;
  expiraEn: string;
}

interface PagoIniciado {
  urlPago: string;
}

const mensajeDe = (err: unknown) =>
  err instanceof ErrorSesion ? err.message : "No se pudo conectar con el servidor. Intente de nuevo.";

const hora = (iso: string) =>
  new Intl.DateTimeFormat("es-GT", { hour: "numeric", minute: "2-digit", timeZone: "America/Guatemala" }).format(new Date(iso));

export default function PasoConfirmar({ hotel, busqueda, disponibles, seleccion }: Props) {
  const pedido = useMemo(
    () => ({
      idHotel: hotel.idHotel,
      fechaEntrada: busqueda.entrada,
      fechaSalida: busqueda.salida,
      habitaciones: Object.entries(seleccion).flatMap(([idTipo, huespedes]) =>
        huespedes.map((h) => ({ idTipoHabitacion: Number(idTipo), huespedes: h })),
      ),
    }),
    [hotel.idHotel, busqueda, seleccion],
  );

  const lineas = disponibles
    .filter((d) => seleccion[d.idTipoHabitacion]?.length)
    .map((d) => ({ ...d, cantidad: seleccion[d.idTipoHabitacion].length }));
  const subtotal = lineas.reduce((s, l) => s + l.precioEstancia * l.cantidad, 0);

  const [codigo, setCodigo] = useState("");
  const [cupon, setCupon] = useState<Cupon | null>(null);
  const [errorCupon, setErrorCupon] = useState<string | null>(null);
  const [revisandoCupon, setRevisandoCupon] = useState(false);

  const [reservacion, setReservacion] = useState<ReservacionCreada | null>(null);
  const [pagando, setPagando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const llaveReserva = useRef<{ firma: string; llave: string } | null>(null);
  const llavePago = useRef<string | null>(null);

  const total = cupon?.total ?? subtotal;
  const anticipo = reservacion?.montoAnticipo ?? calcularAnticipo(total, hotel.porcentajeAnticipo);

  const aplicarCupon = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!codigo.trim()) return;
    setRevisandoCupon(true);
    setErrorCupon(null);
    try {
      const datos = await pedir<Cupon>("/cupones/vista-previa", {
        method: "POST",
        body: JSON.stringify({ ...pedido, codigo: codigo.trim() }),
      });
      setCupon(datos);
    } catch (err) {
      setCupon(null);
      setErrorCupon(mensajeDe(err));
    } finally {
      setRevisandoCupon(false);
    }
  };

  const quitarCupon = () => {
    setCupon(null);
    setCodigo("");
    setErrorCupon(null);
  };

  const pagar = async () => {
    setPagando(true);
    setError(null);
    try {
      let r = reservacion;
      if (!r) {
        const cuerpo = { ...pedido, codigoCupon: cupon?.codigo ?? null };
        const firma = JSON.stringify(cuerpo);
        if (llaveReserva.current?.firma !== firma) llaveReserva.current = { firma, llave: nuevaLlave() };
        r = await pedir<ReservacionCreada>("/reservaciones", {
          method: "POST",
          headers: { "Idempotency-Key": llaveReserva.current.llave },
          body: firma,
        });
        setReservacion(r);
      }

      llavePago.current ??= nuevaLlave();
      const pago = await pedir<PagoIniciado>(`/reservaciones/${r.idReservacion}/pagos/anticipo`, {
        method: "POST",
        headers: { "Idempotency-Key": llavePago.current },
      });
      window.location.assign(pago.urlPago);
    } catch (err) {
      setError(mensajeDe(err));
      setPagando(false);
    }
  };

  const noches = lineas[0]?.noches ?? 0;

  return (
    <div className="grid gap-6">
      <h2 className="text-3xl text-marino-900">Confirmar y pagar</h2>

      <div className="rounded-tarjeta border border-borde p-5">
        <p className="font-semibold text-marino-900">{hotel.nombre}</p>
        <p className="mt-1 text-sm text-texto-suave">
          {fechaCorta(busqueda.entrada)} → {fechaCorta(busqueda.salida)} · {noches} {noches === 1 ? "noche" : "noches"} ·{" "}
          {busqueda.huespedes} {busqueda.huespedes === 1 ? "huésped" : "huéspedes"}
        </p>
        <ul className="mt-4 divide-y divide-borde">
          {lineas.map((l) => (
            <li key={l.idTipoHabitacion} className="flex items-baseline justify-between gap-4 py-2">
              <span>
                {l.cantidad} × {l.nombre}
                <span className="text-sm text-texto-suave">
                  {" "}
                  · {seleccion[l.idTipoHabitacion].join(" + ")}{" "}
                  {seleccion[l.idTipoHabitacion].reduce((a, b) => a + b, 0) === 1 ? "huésped" : "huéspedes"}
                </span>
              </span>
              <span className="font-medium text-marino-900">{formatoQuetzales(l.precioEstancia * l.cantidad)}</span>
            </li>
          ))}
        </ul>
      </div>

      {!reservacion &&
        (cupon ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-tarjeta bg-exito/10 px-5 py-4">
            <p className="flex items-center gap-2 text-exito">
              <i className="ti ti-discount-check text-xl" aria-hidden="true" />
              <span>
                <strong>{cupon.codigo}</strong>
                {cupon.descripcion && <span className="text-texto"> · {cupon.descripcion}</span>}
              </span>
            </p>
            <button type="button" onClick={quitarCupon} className="text-sm font-medium text-marino-700 underline-offset-4 hover:underline">
              Quitar cupón
            </button>
          </div>
        ) : (
          <form onSubmit={aplicarCupon} className="flex flex-col gap-3 sm:flex-row sm:items-start">
            <div className="flex-1">
              <CampoFlotante etiqueta="¿Tiene un cupón?" error={errorCupon ?? undefined}>
                {(p) => (
                  <input
                    {...p}
                    maxLength={30}
                    autoComplete="off"
                    autoCapitalize="characters"
                    placeholder=" "
                    value={codigo}
                    onChange={(e) => {
                      setCodigo(e.target.value.toUpperCase());
                      setErrorCupon(null);
                    }}
                  />
                )}
              </CampoFlotante>
            </div>
            <button
              type="submit"
              disabled={revisandoCupon || !codigo.trim()}
              className="min-h-14 rounded-boton border-[1.5px] border-marino-800 px-6 font-semibold text-marino-800 transition
                         hover:bg-marino-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {revisandoCupon ? "Revisando…" : "Aplicar"}
            </button>
          </form>
        ))}

      <dl className="grid gap-2 border-t border-borde pt-4">
        <div className="flex justify-between gap-4 text-texto">
          <dt>Subtotal</dt>
          <dd>{formatoQuetzales(cupon?.subtotal ?? subtotal)}</dd>
        </div>
        {cupon && cupon.descuento > 0 && (
          <div className="flex justify-between gap-4 text-exito">
            <dt>Descuento ({cupon.codigo})</dt>
            <dd>− {formatoQuetzales(cupon.descuento)}</dd>
          </div>
        )}
        <div className="flex items-baseline justify-between gap-4">
          <dt className="font-medium text-marino-900">Total</dt>
          <dd className="font-display text-3xl text-marino-900">{formatoQuetzales(reservacion?.total ?? total)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-texto">Anticipo a pagar ahora</dt>
          <dd className="text-xl font-semibold text-dorado-700">{formatoQuetzales(anticipo)}</dd>
        </div>
      </dl>

      {reservacion && (
        <p className="flex items-start gap-2 rounded-tarjeta bg-arena-100 px-5 py-4 text-texto">
          <i className="ti ti-clock-hour-4 mt-0.5 text-dorado-700" aria-hidden="true" />
          <span>
            Su reservación <strong>{reservacion.codigo}</strong> está apartada. Pague el anticipo antes de las{" "}
            <strong>{hora(reservacion.expiraEn)}</strong>; si no, se libera automáticamente.
          </span>
        </p>
      )}

      <AnimatePresence>
        {error && (
          <motion.p
            role="alert"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex items-start gap-2 rounded-boton bg-error/10 px-5 py-3 text-error"
          >
            <i className="ti ti-alert-circle mt-0.5" aria-hidden="true" />
            {error}
          </motion.p>
        )}
      </AnimatePresence>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-center gap-2 text-sm text-texto-suave">
          <i className="ti ti-lock" aria-hidden="true" />
          Pagará en la pasarela de pagos. El resto se paga en el hotel.
        </p>
        <BotonFlecha
          texto={reservacion ? "Reintentar pago" : "Pagar anticipo"}
          textoCargando="Abriendo pago…"
          cargando={pagando}
          onClick={pagar}
          className="shrink-0 self-start sm:self-auto"
        />
      </div>
    </div>
  );
}