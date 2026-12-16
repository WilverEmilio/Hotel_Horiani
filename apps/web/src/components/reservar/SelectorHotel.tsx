import "./SelectorHotel.css";
import type { HotelReserva } from "./tipos";

interface Props {
  hoteles: HotelReserva[];
  valor: number;
  alCambiar: (idHotel: number) => void;
}

export default function SelectorHotel({ hoteles, valor, alCambiar }: Props) {
  return (
    <fieldset>
      <legend className="mb-2 block text-sm font-medium text-marino-900">Hotel</legend>
      <div className="selector-hotel">
        {hoteles.map((h) => (
          <label key={h.idHotel}>
            <input
              type="radio"
              name="r-hotel"
              value={h.idHotel}
              checked={valor === h.idHotel}
              onChange={() => alCambiar(h.idHotel)}
              className="selector-hotel__input"
            />
            <span className="selector-hotel__tile">
              <i className="ti ti-building-skyscraper selector-hotel__icono" aria-hidden="true" />
              <span className="selector-hotel__nombre">{h.nombre}</span>
              <span className="selector-hotel__lugar">{h.direccion}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}