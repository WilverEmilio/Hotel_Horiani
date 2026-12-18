/**
 * Formulario de contacto: el mensaje llega a la bandeja del hotel elegido (POST /publico/contacto).
 *
 * - Hotel y asunto se eligen de una lista (no se escriben).
 * - Cloudflare Turnstile ("no soy un robot") en modo explícito; en desarrollo usa el sitekey de
 *   prueba de Cloudflare, que siempre pasa.
 * - Campo trampa "sitioWeb": oculto para personas, los robots lo llenan.
 * - Errores de la API: los de cada campo se muestran debajo del campo; los generales (429, red…)
 *   arriba del botón.
 * - Motion: el formulario se cambia por el mensaje de "enviado" con una transición suave.
 * Estilos de los campos y del botón: FormularioContacto.css (adaptados de Uiverse.io).
 */
import { useEffect, useId, useRef, useState, type ReactNode, type SubmitEvent } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import "../../styles/campo.css";
import "../../styles/campo.css";
import "../../styles/boton-enviar.css";

export interface HotelOpcion {
  idHotel: number;
  nombre: string;
  ciudad: string;
}

interface Props {
  hoteles: HotelOpcion[];
  urlApi: string;
  sitekeyTurnstile: string;
}

const ASUNTOS = [
  { valor: "reservacion", texto: "Reservación" },
  { valor: "informacion", texto: "Información general" },
  { valor: "sugerencia", texto: "Sugerencia o queja" },
  { valor: "otro", texto: "Otro" },
];

type Campo = "idHotel" | "nombre" | "correo" | "telefono" | "asunto" | "mensaje";
type Estado = "inicial" | "enviando" | "enviado";

const VACIO: Record<Campo, string> = { idHotel: "", nombre: "", correo: "", telefono: "", asunto: "", mensaje: "" };

// ── Turnstile ───────────────────────────────────────────────────────────────────────────────
declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opciones: Record<string, unknown>) => string;
      reset: (id?: string) => void;
      remove: (id?: string) => void;
    };
  }
}

const URL_TURNSTILE = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

function cargarTurnstile(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  const existente = document.querySelector<HTMLScriptElement>(`script[src="${URL_TURNSTILE}"]`);
  const script = existente ?? Object.assign(document.createElement("script"), { src: URL_TURNSTILE, async: true });
  if (!existente) document.head.appendChild(script);
  return new Promise((resolver, rechazar) => {
    script.addEventListener("load", () => resolver());
    script.addEventListener("error", () => rechazar(new Error("No se pudo cargar Turnstile")));
  });
}

// ── Campo con etiqueta flotante ───────────────────────────────────────────────────────────────
interface CampoProps {
  etiqueta: string;
  error?: string;
  children: (props: { id: string; className: string; "aria-invalid": boolean; "aria-describedby"?: string }) => ReactNode;
  flecha?: boolean;
}

function CampoFlotante({ etiqueta, error, children, flecha }: CampoProps) {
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

// ── Formulario ────────────────────────────────────────────────────────────────────────────────
export default function FormularioContacto({ hoteles, urlApi, sitekeyTurnstile }: Props) {
  const [valores, setValores] = useState(VACIO);
  const [errores, setErrores] = useState<Partial<Record<Campo, string>>>({});
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [estado, setEstado] = useState<Estado>("inicial");
  const [token, setToken] = useState<string | null>(null);
  const trampa = useRef<HTMLInputElement>(null);
  const cajaTurnstile = useRef<HTMLDivElement>(null);
  const idWidget = useRef<string | null>(null);

  // Muestra el widget de Turnstile (y lo vuelve a mostrar al escribir otro mensaje).
  useEffect(() => {
    if (estado === "enviado") return;
    let cancelado = false;
    cargarTurnstile()
      .then(() => {
        if (cancelado || !cajaTurnstile.current || !window.turnstile || idWidget.current) return;
        idWidget.current = window.turnstile.render(cajaTurnstile.current, {
          sitekey: sitekeyTurnstile,
          language: "es",
          theme: "light",
          callback: (t: string) => setToken(t),
          "expired-callback": () => setToken(null),
          "error-callback": () => setToken(null),
        });
      })
      .catch(() => setErrorGeneral("No se pudo cargar la verificación. Revise su conexión y recargue la página."));
    return () => {
      cancelado = true;
      if (idWidget.current && window.turnstile) window.turnstile.remove(idWidget.current);
      idWidget.current = null;
    };
  }, [estado, sitekeyTurnstile]);

  const cambiar = (campo: Campo, valor: string) => {
    setValores((v) => ({ ...v, [campo]: valor }));
    if (errores[campo]) setErrores((e) => ({ ...e, [campo]: undefined }));
  };

  const enviar = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorGeneral(null);
    if (!token) {
      setErrorGeneral("Marque la casilla de verificación antes de enviar.");
      return;
    }

    setEstado("enviando");
    try {
      const r = await fetch(`${urlApi}/api/v1/publico/contacto`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idHotel: Number(valores.idHotel),
          nombre: valores.nombre,
          correo: valores.correo,
          telefono: valores.telefono.trim() || null,
          asunto: valores.asunto,
          mensaje: valores.mensaje,
          tokenTurnstile: token,
          sitioWeb: trampa.current?.value || null,
        }),
        signal: AbortSignal.timeout(20_000),
      });

      if (r.ok) {
        setEstado("enviado");
        setValores(VACIO);
        setToken(null);
        return;
      }

      const cuerpo = await r.json().catch(() => null);
      const porCampo: Partial<Record<Campo, string>> = {};
      for (const d of cuerpo?.detalles ?? []) {
        const campo = String(d.campo ?? "").split(".").pop() as Campo;
        if (campo in VACIO) porCampo[campo] = d.mensaje;
      }
      setErrores(porCampo);
      setErrorGeneral(
        Object.keys(porCampo).length > 0
          ? "Revise los campos marcados."
          : (cuerpo?.mensaje ?? "No se pudo enviar el mensaje. Intente de nuevo."),
      );
    } catch {
      setErrorGeneral("No se pudo conectar con el servidor. Revise su conexión e intente de nuevo.");
    }
    // El token de Turnstile se usa una sola vez: se pide otro para el siguiente intento.
    setToken(null);
    if (idWidget.current && window.turnstile) window.turnstile.reset(idWidget.current);
    setEstado("inicial");
  };

  const enviando = estado === "enviando";

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence mode="wait" initial={false}>
        {estado === "enviado" ? (
          <motion.div
            key="enviado"
            role="status"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col items-center gap-5 py-16 text-center"
          >
            <motion.span
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 260, damping: 18, delay: 0.1 }}
              className="grid size-20 place-items-center rounded-full bg-exito/15 text-4xl text-exito"
            >
              <i className="ti ti-check" aria-hidden="true" />
            </motion.span>
            <h3 className="text-3xl text-marino-900">¡Mensaje enviado!</h3>
            <p className="max-w-sm text-texto-suave">
              Gracias por escribirnos. El hotel le responderá pronto al correo o teléfono que nos dejó.
            </p>
            <button
              type="button"
              onClick={() => setEstado("inicial")}
              className="mt-2 font-medium text-marino-700 underline-offset-4 hover:underline"
            >
              Enviar otro mensaje
            </button>
          </motion.div>
        ) : (
          <motion.form
            key="formulario"
            onSubmit={enviar}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="grid gap-6 sm:grid-cols-2"
            aria-busy={enviando}
          >
            <div className="sm:col-span-2">
              <CampoFlotante etiqueta="Hotel" error={errores.idHotel} flecha>
                {(p) => (
                  <select {...p} required value={valores.idHotel} onChange={(e) => cambiar("idHotel", e.target.value)}>
                    <option value="" disabled>
                      Elija el hotel
                    </option>
                    {hoteles.map((h) => (
                      <option key={h.idHotel} value={h.idHotel}>
                        {h.nombre} · {h.ciudad}
                      </option>
                    ))}
                  </select>
                )}
              </CampoFlotante>
            </div>

            <CampoFlotante etiqueta="Nombre completo" error={errores.nombre}>
              {(p) => (
                <input
                  {...p}
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  autoComplete="name"
                  placeholder=" "
                  value={valores.nombre}
                  onChange={(e) => cambiar("nombre", e.target.value)}
                />
              )}
            </CampoFlotante>

            <CampoFlotante etiqueta="Correo" error={errores.correo}>
              {(p) => (
                <input
                  {...p}
                  type="email"
                  required
                  maxLength={255}
                  autoComplete="email"
                  placeholder=" "
                  value={valores.correo}
                  onChange={(e) => cambiar("correo", e.target.value)}
                />
              )}
            </CampoFlotante>

            <CampoFlotante etiqueta="Teléfono (opcional)" error={errores.telefono}>
              {(p) => (
                <input
                  {...p}
                  type="tel"
                  maxLength={20}
                  pattern="[0-9+\- ]{7,20}"
                  autoComplete="tel"
                  placeholder=" "
                  value={valores.telefono}
                  onChange={(e) => cambiar("telefono", e.target.value)}
                />
              )}
            </CampoFlotante>

            <CampoFlotante etiqueta="Asunto" error={errores.asunto} flecha>
              {(p) => (
                <select {...p} required value={valores.asunto} onChange={(e) => cambiar("asunto", e.target.value)}>
                  <option value="" disabled>
                    Elija el asunto
                  </option>
                  {ASUNTOS.map((a) => (
                    <option key={a.valor} value={a.valor}>
                      {a.texto}
                    </option>
                  ))}
                </select>
              )}
            </CampoFlotante>

            <div className="sm:col-span-2">
              <CampoFlotante etiqueta="Mensaje" error={errores.mensaje}>
                {(p) => (
                  <textarea
                    {...p}
                    required
                    minLength={10}
                    maxLength={2000}
                    placeholder=" "
                    value={valores.mensaje}
                    onChange={(e) => cambiar("mensaje", e.target.value)}
                  />
                )}
              </CampoFlotante>
              <p className="mt-1 pr-1 text-right text-xs text-texto-suave">{valores.mensaje.length} / 2000</p>
            </div>

            {/* Campo trampa: fuera de la vista y del teclado. Las personas no lo ven; los robots lo llenan. */}
            <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
              <label>
                Sitio web
                <input ref={trampa} type="text" name="sitio_web" tabIndex={-1} autoComplete="off" />
              </label>
            </div>

            <div className="sm:col-span-2 flex flex-col gap-5">
              <div ref={cajaTurnstile} className="min-h-[65px]" />

              <AnimatePresence>
                {errorGeneral && (
                  <motion.p
                    role="alert"
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="flex items-start gap-2 rounded-boton bg-error/10 px-4 py-3 text-error"
                  >
                    <i className="ti ti-alert-circle mt-0.5" aria-hidden="true" />
                    {errorGeneral}
                  </motion.p>
                )}
              </AnimatePresence>

              <button type="submit" className="boton-enviar self-start" disabled={enviando} data-enviando={enviando || undefined}>
                <div className="boton-enviar__ala">
                  <svg height="24" width="24" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                    <path d="M0 0h24v24H0z" fill="none" />
                    <path
                      d="M1.946 9.315c-.522-.174-.527-.455.01-.634l19.087-6.362c.529-.176.832.12.684.638l-5.454 19.086c-.15.529-.455.547-.679.045L12 14l6-8-8 6-8.054-2.685z"
                      fill="currentColor"
                    />
                  </svg>
                </div>
                <span>{enviando ? "Enviando…" : "Enviar mensaje"}</span>
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}