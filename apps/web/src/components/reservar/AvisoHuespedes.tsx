interface Props {
  buscados: number;
  asignados: number;
}

const personas = (n: number) => `${n} ${n === 1 ? "huésped" : "huéspedes"}`;

export default function AvisoHuespedes({ buscados, asignados }: Props) {
  const diferencia = buscados - asignados;

  if (asignados === 0) {
    return (
      <p className="flex items-center gap-2 text-texto-suave">
        <i className="ti ti-info-circle" aria-hidden="true" />
        Elija las habitaciones para {personas(buscados)}.
      </p>
    );
  }

  if (diferencia === 0) {
    return (
      <p className="flex items-center gap-2 font-medium text-exito">
        <i className="ti ti-circle-check" aria-hidden="true" />
        Los {personas(buscados)} tienen habitación.
      </p>
    );
  }

  return (
    <p className="flex items-center gap-2 font-medium text-dorado-700">
      <i className="ti ti-alert-triangle" aria-hidden="true" />
      {diferencia > 0
        ? `Falta acomodar a ${personas(diferencia)}.`
        : `Las habitaciones suman ${personas(asignados)}, pero buscó para ${personas(buscados)}.`}
    </p>
  );
}