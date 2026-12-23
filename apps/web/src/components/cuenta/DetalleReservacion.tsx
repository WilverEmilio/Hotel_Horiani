import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { formatoQuetzales } from "../../lib/api";
import { fechaCorta } from "../../lib/fechas";
import { nuevaLlave } from "../../lib/llave";
import { horaGuatemala, puedePagar, type EstadoReservacion as Estado } from "../../lib/reservaciones";
import { ErrorSesion, pedir, recuperarSesion, type Perfil, alCambiarSesion} from "../../lib/sesion";
import { Confetti } from "../ui/Confetti";
import BotonFlecha from "../reservar/BotonFlecha";
import PasoCuenta from "../reservar/PasoCuenta";
import EstadoReservacion from "./EstadoReservacion";

export interface HotelContacto {
  idHotel: number;
  nombre: string;
  telefono: string | null;
  correo: string | null;
}

interface Noche {
  fecha: string;
  precio: number;
}

interface HabitacionReservada {
  idReservacionHabitacion: number;
  tipo: string;
  huespedes: number;
  subtotal: number;
  noches: Noche[];
}

interface Detalle {
  idReservacion: number;
  codigo: string;
  idHotel: number;
  hotel: string;
  fechaEntrada: string;
  fechaSalida: string;
  noches: number;
  estado: Estado;
  subtotal: number;
  descuento: number;
  total: number;
  baseImponible: number;
  iva: number;
  montoAnticipo: number;
  codigoCupon: string | null;
  expiraEn: string | null;
  habitaciones: HabitacionReservada[];
}

type ResultadoPago = "aprobado" | "rechazado" | "anulado" | "error";

const internacional = (telefono: string) => {
  const digitos = telefono.replace(/\D/g, "");
  return digitos.length === 8 ? `502${digitos}` : digitos;
};

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

function leerDireccion(): { id: number | null; pago: ResultadoPago | null } {
  const url = new URL(window.location.href);
  const id = Number(url.searchParams.get("id"));
  const pago = url.searchParams.get("pago") as ResultadoPago | null;
  if (pago) {
    url.searchParams.delete("pago");
    window.history.replaceState(null, "", url);
  }
  return { id: Number.isInteger(id) && id > 0 ? id : null, pago };
}

export default function DetalleReservacion({ hoteles }: { hoteles: HotelContacto[] }) {
  const [perfil, setPerfil] = useState<Perfil | null | undefined>(undefined);
  const [detalle, setDetalle] = useState<Detalle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<ResultadoPago | "confirmando" | null>(null);
  const [pagando, setPagando] = useState(false);
  const [errorPago, setErrorPago] = useState<string | null>(null);
  const direccion = useRef<{ id: number | null; pago: ResultadoPago | null } | null>(null);
  const llavePago = useRef<string | null>(null);

  useEffect(() => {
    direccion.current = leerDireccion();
    recuperarSesion().then(setPerfil);

    return alCambiarSesion(setPerfil);
  }, []);

  const esCliente = perfil?.idCliente != null;

  useEffect(() => {
    if (!esCliente || !direccion.current?.id) return;
    const { id, pago } = direccion.current;

    (async () => {
      try {
        let d = await pedir<Detalle>(`/reservaciones/${id}`);
        if (pago === "aprobado" && d.estado === "pendiente_pago") {
          setAviso("confirmando");
          setDetalle(d);
          for (let i = 0; i < 4 && d.estado === "pendiente_pago"; i++) {
            await esperar(2000);
            d = await pedir<Detalle>(`/reservaciones/${id}`);
          }
        }
        setDetalle(d);
        if (pago === "aprobado") setAviso(d.estado === "pendiente_pago" ? "confirmando" : "aprobado");
        else if (pago) setAviso(pago);
      } catch (err) {
        setError(
          err instanceof ErrorSesion && (err.estado === 404 || err.estado === 403)
            ? "No encontramos esta reservación en su cuenta."
            : err instanceof ErrorSesion
              ? err.message
              : "No se pudo conectar con el servidor. Intente de nuevo.",
        );
      }
    })();
  }, [esCliente]);

  const pagar = async () => {
    if (!detalle) return;
    setPagando(true);
    setErrorPago(null);
    try {
      llavePago.current ??= nuevaLlave();
      const pago = await pedir<{ urlPago: string }>(`/reservaciones/${detalle.idReservacion}/pagos/anticipo`, {
        method: "POST",
        headers: { "Idempotency-Key": llavePago.current },
      });
      window.location.assign(pago.urlPago);
    } catch (err) {
      setErrorPago(err instanceof ErrorSesion ? err.message : "No se pudo conectar con el servidor. Intente de nuevo.");
      setPagando(false);
    }
  };

  const volver = (
    <a href="/mis-reservaciones" className="inline-flex items-center gap-1.5 text-sm font-medium text-marino-700 hover:underline">
      <i className="ti ti-arrow-left" aria-hidden="true" />
      Mis reservaciones
    </a>
  );

  if (perfil === undefined) return <div className="h-64 animate-pulse rounded-tarjeta bg-arena-100" aria-hidden="true" />;

  if (!esCliente) {
    return (
      <div className="rounded-tarjeta bg-superficie p-6 shadow-suave md:p-8">
        <PasoCuenta
          alCambiar={setPerfil}
          invitacion="Entre con su cuenta para ver esta reservación."
          avisoPersonal="Esta página es para clientes. Las reservaciones de los huéspedes se consultan en el panel administrativo."
        />
      </div>
    );
  }

  if (!direccion.current?.id || error) {
    return (
      <div className="grid gap-6">
        {volver}
        <div className="rounded-tarjeta bg-superficie p-10 text-center shadow-suave">
          <i className="ti ti-file-search text-5xl text-arena-400" aria-hidden="true" />
          <p className="mt-4 text-lg text-texto">{error ?? "Falta el número de la reservación."}</p>
        </div>
      </div>
    );
  }

  if (!detalle) return <div className="h-96 animate-pulse rounded-tarjeta bg-arena-100" aria-hidden="true" />;

  const hotel = hoteles.find((h) => h.idHotel === detalle.idHotel);
  const pagable = puedePagar(detalle);
  const anticipoPagado = ["confirmada", "en_curso", "finalizada"].includes(detalle.estado);

  const tipos = Object.values(
    detalle.habitaciones.reduce<Record<string, { tipo: string; huespedes: number[]; subtotal: number; noches: Noche[] }>>(
      (acc, h) => {
        const g = (acc[h.tipo] ??= { tipo: h.tipo, huespedes: [], subtotal: 0, noches: h.noches });
        g.huespedes.push(h.huespedes);
        g.subtotal += h.subtotal;
        return acc;
      },
      {},
    ),
  );

  return (
    <div className="grid gap-6">
      {volver}

      <AnimatePresence>
        {aviso && (
          <motion.div
            role="status"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className={`flex items-start gap-3 rounded-tarjeta px-5 py-4 ${
              aviso === "aprobado"
                ? "bg-exito/10 text-exito"
                : aviso === "confirmando"
                  ? "bg-arena-100 text-texto"
                  : "bg-error/10 text-error"
            }`}
          >
            <i
              className={`ti mt-0.5 text-2xl ${
                aviso === "aprobado"
                  ? "ti-circle-check"
                  : aviso === "confirmando"
                    ? "ti-loader-2 animate-spin"
                    : "ti-alert-circle"
              }`}
              aria-hidden="true"
            />
            <div>
              {aviso === "aprobado" && (
                <>
                  <p className="text-lg font-semibold">¡Pago aprobado! Su reservación está confirmada.</p>
                  <p className="text-texto">Le esperamos el {fechaCorta(detalle.fechaEntrada)}. El resto se paga en el hotel.</p>
                </>
              )}
              {aviso === "confirmando" && (
                <p>Estamos confirmando su pago. Si en unos minutos no cambia a «Confirmada», recargue la página.</p>
              )}
              {aviso === "rechazado" && (
                <p>
                  El pago fue rechazado y no se cobró nada.
                  {pagable && ` Puede intentarlo de nuevo antes de las ${horaGuatemala(detalle.expiraEn!)}`}
                </p>
              )}
              {aviso === "anulado" && (
                <p>
                  El pago llegó cuando el plazo de la reservación ya había vencido. Comuníquese con el hotel para la devolución.
                </p>
              )}
              {aviso === "error" && <p>No pudimos confirmar el pago. Revise el estado abajo o comuníquese con el hotel.</p>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {aviso === "aprobado" && (
        <Confetti
          className="pointer-events-none fixed inset-0 z-50 size-full"
          options={{ particleCount: 120, spread: 80, origin: { y: 0.3 }, colors: ["#c9a84c", "#1b3a6b", "#e6d3a0", "#ffffff"] }}
        />
      )}

      <article className="rounded-tarjeta bg-superficie p-6 shadow-suave md:p-8">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-borde pb-5">
          <div>
            <p className="font-mono text-sm text-texto-suave">{detalle.codigo}</p>
            <h2 className="mt-1 text-3xl text-marino-900">{detalle.hotel}</h2>
            <p className="mt-1 text-texto-suave">
              {fechaCorta(detalle.fechaEntrada)} → {fechaCorta(detalle.fechaSalida)} · {detalle.noches}{" "}
              {detalle.noches === 1 ? "noche" : "noches"}
            </p>
          </div>
          <EstadoReservacion estado={detalle.estado} />
        </header>

        <ul className="divide-y divide-borde">
          {tipos.map((t) => (
            <li key={t.tipo} className="py-4">
              <div className="flex items-baseline justify-between gap-4">
                <p className="text-texto">
                  {t.huespedes.length} × {t.tipo}
                  <span className="text-sm text-texto-suave">
                    {" "}
                    · {t.huespedes.join(" + ")} {t.huespedes.reduce((a, b) => a + b, 0) === 1 ? "huésped" : "huéspedes"}
                  </span>
                </p>
                <p className="font-medium text-marino-900">{formatoQuetzales(t.subtotal)}</p>
              </div>
              <details className="mt-1 text-sm text-texto-suave">
                <summary className="cursor-pointer select-none hover:text-marino-700">Precio por noche</summary>
                <ul className="mt-2 grid gap-1 pl-4">
                  {t.noches.map((n) => (
                    <li key={n.fecha} className="flex justify-between gap-4 sm:max-w-xs">
                      <span>{fechaCorta(n.fecha)}</span>
                      <span>{formatoQuetzales(n.precio)}</span>
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          ))}
        </ul>

        <dl className="grid gap-2 border-t border-borde pt-4">
          <div className="flex justify-between gap-4 text-texto">
            <dt>Subtotal</dt>
            <dd>{formatoQuetzales(detalle.subtotal)}</dd>
          </div>
          {detalle.descuento > 0 && (
            <div className="flex justify-between gap-4 text-exito">
              <dt>Descuento{detalle.codigoCupon && ` (${detalle.codigoCupon})`}</dt>
              <dd>− {formatoQuetzales(detalle.descuento)}</dd>
            </div>
          )}
          <div className="flex items-baseline justify-between gap-4">
            <dt className="font-medium text-marino-900">Total</dt>
            <dd className="font-display text-3xl text-marino-900">{formatoQuetzales(detalle.total)}</dd>
          </div>
          <div className="flex justify-between gap-4 text-xs text-texto-suave">
            <dt>Incluye IVA</dt>
            <dd>
              {formatoQuetzales(detalle.baseImponible)} + IVA {formatoQuetzales(detalle.iva)}
            </dd>
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-4">
            <dt className="text-texto">{anticipoPagado ? "Anticipo pagado" : "Anticipo"}</dt>
            <dd className="text-xl font-semibold text-dorado-700">{formatoQuetzales(detalle.montoAnticipo)}</dd>
          </div>
          <div className="flex justify-between gap-4 text-sm text-texto-suave">
            <dt>A pagar en el hotel</dt>
            <dd>{formatoQuetzales(Math.max(detalle.total - detalle.montoAnticipo, 0))}</dd>
          </div>
        </dl>

        {pagable && (
          <div className="mt-6 grid gap-4 rounded-tarjeta bg-dorado-500/10 p-5 sm:grid-cols-[1fr_auto] sm:items-center">
            <p className="flex items-start gap-2 text-texto">
              <i className="ti ti-clock-hour-4 mt-0.5 text-dorado-700" aria-hidden="true" />
              Pague el anticipo antes de las <strong>{horaGuatemala(detalle.expiraEn!)}</strong> para confirmar; si no, la
              reservación se libera.
            </p>
            <BotonFlecha texto="Pagar anticipo" textoCargando="Abriendo pago…" cargando={pagando} onClick={pagar} />
            {errorPago && (
              <p role="alert" className="flex items-start gap-2 text-error sm:col-span-2">
                <i className="ti ti-alert-circle mt-0.5" aria-hidden="true" />
                {errorPago}
              </p>
            )}
          </div>
        )}
      </article>

      {hotel && !["cancelada", "expirada", "finalizada", "no_presentado"].includes(detalle.estado) && (
        <aside className="rounded-tarjeta border border-borde bg-superficie p-6">
          <h3 className="text-xl text-marino-900">¿Necesita cambiar o cancelar?</h3>
          <p className="mt-1 text-texto-suave">
            Comuníquese con {hotel.nombre} e indique el código <strong className="font-mono">{detalle.codigo}</strong>.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            {hotel.telefono && (
              <a
                href={`tel:+${internacional(hotel.telefono)}`}
                className="inline-flex items-center gap-2 rounded-boton bg-arena-100 px-4 py-2 text-marino-800 hover:bg-arena-200"
              >
                <i className="ti ti-phone" aria-hidden="true" />
                {hotel.telefono}
              </a>
            )}
            {hotel.telefono && (
              <a
                href={`https://wa.me/${internacional(hotel.telefono)}?text=${encodeURIComponent(`Hola, tengo la reservación ${detalle.codigo}.`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-boton bg-arena-100 px-4 py-2 text-marino-800 hover:bg-arena-200"
              >
                <i className="ti ti-brand-whatsapp" aria-hidden="true" />
                WhatsApp
              </a>
            )}
            {hotel.correo && (
              <a
                href={`mailto:${hotel.correo}?subject=${encodeURIComponent(`Reservación ${detalle.codigo}`)}`}
                className="inline-flex items-center gap-2 rounded-boton bg-arena-100 px-4 py-2 text-marino-800 hover:bg-arena-200"
              >
                <i className="ti ti-mail" aria-hidden="true" />
                {hotel.correo}
              </a>
            )}
          </div>
        </aside>
      )}
    </div>
  );
}