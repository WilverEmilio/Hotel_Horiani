import { useState, type SubmitEvent } from "react";
import { ErrorSesion, iniciarSesion } from "../../lib/sesion";
import CampoFlotante from "../ui/CampoFlotante";
import BotonFlecha from "./BotonFlecha";

export default function CuentaEntrar() {
  const [correo, setCorreo] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [verContrasena, setVerContrasena] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const enviar = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      await iniciarSesion(correo.trim(), contrasena);
    } catch (err) {
      setError(err instanceof ErrorSesion ? err.message : "No se pudo conectar con el servidor. Intente de nuevo.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <form onSubmit={enviar} className="grid gap-5" aria-busy={enviando}>
      <CampoFlotante etiqueta="Correo">
        {(p) => (
          <input
            {...p}
            type="email"
            required
            maxLength={255}
            autoComplete="email"
            placeholder=" "
            value={correo}
            onChange={(e) => setCorreo(e.target.value)}
          />
        )}
      </CampoFlotante>

      <div className="relative">
        <CampoFlotante etiqueta="Contraseña">
          {(p) => (
            <input
              {...p}
              type={verContrasena ? "text" : "password"}
              required
              maxLength={128}
              autoComplete="current-password"
              placeholder=" "
              value={contrasena}
              onChange={(e) => setContrasena(e.target.value)}
              className={`${p.className} pr-12`}
            />
          )}
        </CampoFlotante>
        <BotonVerContrasena visible={verContrasena} alCambiar={setVerContrasena} />
      </div>

      {error && (
        <p role="alert" className="flex items-start gap-2 rounded-boton bg-error/10 px-5 py-3 text-error">
          <i className="ti ti-alert-circle mt-0.5" aria-hidden="true" />
          {error}
        </p>
      )}

      <BotonFlecha type="submit" texto="Entrar" textoCargando="Entrando…" cargando={enviando} />
    </form>
  );
}

export function BotonVerContrasena({ visible, alCambiar }: { visible: boolean; alCambiar: (v: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => alCambiar(!visible)}
      className="absolute right-3 top-3 grid size-8 place-items-center rounded-full text-texto-suave transition hover:bg-arena-100 hover:text-marino-800"
      aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
      aria-pressed={visible}
    >
      <i className={`ti ${visible ? "ti-eye-off" : "ti-eye"} text-lg`} aria-hidden="true" />
    </button>
  );
}