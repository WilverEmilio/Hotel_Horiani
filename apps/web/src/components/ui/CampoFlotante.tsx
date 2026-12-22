/**
 * Campo con etiqueta flotante (estilo de styles/campo.css, Uiverse alexruix/slippery-snail-18).
 * Recibe el control como función para pasarle el id, la clase y los atributos de accesibilidad:
 *
 *   <CampoFlotante etiqueta="Correo" error={errores.correo}>
 *     {(p) => <input {...p} type="email" placeholder=" " />}
 *   </CampoFlotante>
 *
 * El placeholder " " es necesario: la etiqueta sube con :not(:placeholder-shown).
 */
import { useId, type ReactNode } from "react";
import "../../styles/campo.css";

export interface PropsControl {
  id: string;
  className: string;
  "aria-invalid": boolean;
  "aria-describedby"?: string;
}

interface Props {
  etiqueta: string;
  error?: string;
  children: (props: PropsControl) => ReactNode;
  flecha?: boolean;
}

export default function CampoFlotante({ etiqueta, error, children, flecha }: Props) {
  const id = useId();
  const idError = `${id}-error`;
  return (
    <div className={`campo ${error ? "campo--error" : ""}`}>
      {children({
        id,
        className: "campo__control",
        "aria-invalid": Boolean(error),
        "aria-describedby": error ? idError : undefined,
      })}
      <label htmlFor={id} className="campo__etiqueta">
        {etiqueta}
      </label>
      {flecha && <i className="ti ti-chevron-down campo__flecha" aria-hidden="true" />}
      {error && (
        <p id={idError} className="campo__ayuda">
          {error}
        </p>
      )}
    </div>
  );
}