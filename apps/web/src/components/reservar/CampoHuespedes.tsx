/**
 * Cantidad de huéspedes con botones − / + y el número animado con el Counter de React Bits.
 * El número no se escribe: así no hay valores inválidos (0, vacío, 2.5) que validar.
 */
import Counter from "../ui/Counter";

interface Props {
  valor: number;
  minimo?: number;
  maximo?: number;
  alCambiar: (valor: number) => void;
}

export default function CampoHuespedes({ valor, minimo = 1, maximo = 20, alCambiar }: Props) {
  return (
    <div className="campo">
      <div className="huespedes" role="group" aria-labelledby="r-huespedes-etiqueta">
        <button
          type="button"
          className="huespedes__boton"
          onClick={() => alCambiar(Math.max(minimo, valor - 1))}
          disabled={valor <= minimo}
          aria-label="Quitar un huésped"
        >
          <i className="ti ti-minus" aria-hidden="true" />
        </button>

        <span className="huespedes__valor" aria-live="polite">
          <Counter value={valor} fontSize="1.25rem" fontWeight={600} intro={false} motionBlur={false} />
        </span>

        <button
          type="button"
          className="huespedes__boton"
          onClick={() => alCambiar(Math.min(maximo, valor + 1))}
          disabled={valor >= maximo}
          aria-label="Agregar un huésped"
        >
          <i className="ti ti-plus" aria-hidden="true" />
        </button>
      </div>
      <span id="r-huespedes-etiqueta" className="campo__etiqueta campo__etiqueta--arriba">
        Huéspedes
      </span>
    </div>
  );
}