import "../../styles/boton-enviar.css";
import { formatoQuetzales } from "../../lib/api";
import Counter from "../ui/Counter";
import { ShineBorder } from "../ui/ShineBorder";
import AvisoHuespedes from "./AvisoHuespedes";
import type { Disponible, Seleccion } from "./tipos";

interface Props {
  disponibles: Disponible[];
  seleccion: Seleccion;
  buscados: number;
  asignados: number;
  porcentajeAnticipo: number;
  alContinuar: () => void;
}

export function calcularAnticipo(total: number, porcentaje: number): number {
  const centavos = Math.round(total * 100);
  return Math.ceil(Math.round(centavos * porcentaje * 100) / 10_000) / 100;
}

const MONEDA: Intl.NumberFormatOptions = { style: "currency", currency: "GTQ" };

export default function ResumenReserva({
  disponibles,
  seleccion,
  buscados,
  asignados,
  porcentajeAnticipo,
  alContinuar,
}: Props) {
  const lineas = disponibles
    .filter((d) => seleccion[d.idTipoHabitacion]?.length)
    .map((d) => {
      const cantidad = seleccion[d.idTipoHabitacion].length;
      return { id: d.idTipoHabitacion, nombre: d.nombre, cantidad, noches: d.noches, subtotal: d.precioEstancia * cantidad };
    });
  const total = lineas.reduce((s, l) => s + l.subtotal, 0);
  const anticipo = calcularAnticipo(total, porcentajeAnticipo);
  const listo = asignados > 0 && asignados === buscados;
  const porcentaje = new Intl.NumberFormat("es-GT", { maximumFractionDigits: 2 }).format(porcentajeAnticipo);

  return (
    <aside className="relative mt-8 rounded-tarjeta bg-superficie p-6 shadow-suave md:p-8" aria-label="Resumen de la reservación">
      <ShineBorder borderWidth={2} duration={12} shineColor={["#c9a84c", "#1b3a6b", "#e6d3a0"]} />

      <h3 className="text-2xl text-marino-900">Su reservación</h3>

      {lineas.length === 0 ? (
        <p className="mt-3 text-texto-suave">Aún no ha elegido habitaciones.</p>
      ) : (
        <ul className="mt-4 divide-y divide-borde">
          {lineas.map((l) => (
            <li key={l.id} className="flex items-baseline justify-between gap-4 py-2.5">
              <span className="text-texto">
                {l.cantidad} × {l.nombre}
                <span className="text-sm text-texto-suave"> · {l.noches} {l.noches === 1 ? "noche" : "noches"}</span>
              </span>
              <span className="font-medium text-marino-900">{formatoQuetzales(l.subtotal)}</span>
            </li>
          ))}
        </ul>
      )}

      <dl className="mt-4 grid gap-2 border-t border-borde pt-4">
        <div className="flex items-baseline justify-between gap-4">
          <dt className="font-medium text-marino-900">Total</dt>
          <dd className="font-display text-3xl text-marino-900">
            <Counter value={total} locale="es-GT" format={MONEDA} fontSize="1.875rem" intro={false} motionBlur={false} />
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-texto">
            Anticipo en línea <span className="text-sm text-texto-suave">({porcentaje} %)</span>
          </dt>
          <dd className="text-xl font-semibold text-dorado-700">
            <Counter value={anticipo} locale="es-GT" format={MONEDA} fontSize="1.25rem" fontWeight={600} intro={false} motionBlur={false} />
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-4 text-sm text-texto-suave">
          <dt>A pagar en el hotel</dt>
          <dd>{formatoQuetzales(Math.max(total - anticipo, 0))}</dd>
        </div>
      </dl>
      <p className="mt-2 text-xs text-texto-suave">Precios con IVA incluido. Si tiene un cupón, lo podrá aplicar en el siguiente paso.</p>

      <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <AvisoHuespedes buscados={buscados} asignados={asignados} />
        <button
          type="button"
          className="boton-enviar boton-enviar--flecha shrink-0 self-start sm:self-auto"
          disabled={!listo}
          onClick={alContinuar}
        >
          <div className="boton-enviar__ala">
            <svg height="24" width="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"
                 strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12h14" />
              <path d="M13 18l6-6" />
              <path d="M13 6l6 6" />
            </svg>
          </div>
          <span>Continuar</span>
        </button>
      </div>
    </aside>
  );
}