/**
 * Botón de Uiverse (styles/boton-enviar.css) con flecha: "Continuar", "Entrar", "Crear cuenta"…
 * Con `cargando`, la flecha se queda volando y el botón no se puede volver a presionar.
 */
import "../../styles/boton-enviar.css";

interface Props {
  texto: string;
  textoCargando?: string;
  cargando?: boolean;
  disabled?: boolean;
  type?: "button" | "submit";
  onClick?: () => void;
  className?: string;
}

export default function BotonFlecha({
  texto,
  textoCargando,
  cargando = false,
  disabled = false,
  type = "button",
  onClick,
  className = "",
}: Props) {
  return (
    <button
      type={type}
      className={`boton-enviar boton-enviar--flecha ${className}`}
      disabled={disabled || cargando}
      data-enviando={cargando || undefined}
      aria-busy={cargando}
      onClick={onClick}
    >
      <div className="boton-enviar__ala">
        <svg height="24" width="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"
             strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 12h14" />
          <path d="M13 18l6-6" />
          <path d="M13 6l6 6" />
        </svg>
      </div>
      <span>{cargando ? (textoCargando ?? texto) : texto}</span>
    </button>
  );
}