/**
 * Contador compacto − número + (los mismos botones redondos que el campo de huéspedes del paso 1).
 * El número se anima con el Counter de React Bits.
 */
import "./PasoFechas.css";
import Counter from "../ui/Counter";

interface Props {
  valor: number;
  minimo: number;
  maximo: number;
  nombre: string;
  alCambiar: (valor: number) => void;
}

export default function Contador({ valor, minimo, maximo, nombre, alCambiar }: Props) {
  return (
    <div className="inline-flex items-center gap-3" role="group" aria-label={nombre}>
      <button
        type="button"
        className="huespedes__boton"
        onClick={() => alCambiar(valor - 1)}
        disabled={valor <= minimo}
        aria-label={`Quitar ${nombre}`}
      >
        <i className="ti ti-minus" aria-hidden="true" />
      </button>
      <span className="huespedes__valor min-w-6 text-center" aria-live="polite">
        <Counter value={valor} fontSize="1.25rem" fontWeight={600} intro={false} motionBlur={false} />
      </span>
      <button
        type="button"
        className="huespedes__boton"
        onClick={() => alCambiar(valor + 1)}
        disabled={valor >= maximo}
        aria-label={`Agregar ${nombre}`}
      >
        <i className="ti ti-plus" aria-hidden="true" />
      </button>
    </div>
  );
}