import { useState, type SubmitEvent } from "react";
import { ErrorSesion, registrarse, type DatosRegistro } from "../../lib/sesion";
import CampoFlotante from "../ui/CampoFlotante";
import BotonFlecha from "./BotonFlecha";
import { BotonVerContrasena } from "./CuentaEntrar";

type Campo = keyof DatosRegistro;
type Errores = Partial<Record<Campo, string>>;

const VACIO: DatosRegistro = {
  nombres: "",
  apellidos: "",
  correo: "",
  telefono: "",
  tipoDocumento: "dpi",
  numeroDocumento: "",
  pais: "Guatemala",
  contrasena: "",
};

const limpiarDocumento = (texto: string) => texto.replace(/[\s-]/g, "");

function validar(d: DatosRegistro): Errores {
  const e: Errores = {};
  if (!d.nombres.trim()) e.nombres = "Escriba sus nombres.";
  if (!d.apellidos.trim()) e.apellidos = "Escriba sus apellidos.";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.correo.trim())) e.correo = "Escriba un correo válido.";
  if (!/^[0-9+\- ]{7,20}$/.test(d.telefono.trim())) e.telefono = "Escriba un teléfono válido (solo números).";
  const documento = limpiarDocumento(d.numeroDocumento);
  if (d.tipoDocumento === "dpi" && !/^\d{13}$/.test(documento)) {
    e.numeroDocumento = "El DPI tiene 13 dígitos.";
  }
  if (d.tipoDocumento === "pasaporte" && !/^[A-Za-z0-9]{5,30}$/.test(documento)) {
    e.numeroDocumento = "Escriba el número de pasaporte (letras y números).";
  }
  if (d.tipoDocumento === "pasaporte" && !d.pais.trim()) e.pais = "Escriba el país que emitió el pasaporte.";
  if (d.contrasena.length < 8) e.contrasena = "Use al menos 8 caracteres.";
  return e;
}

export default function CuentaRegistro() {
  const [datos, setDatos] = useState(VACIO);
  const [errores, setErrores] = useState<Errores>({});
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [verContrasena, setVerContrasena] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const cambiar = (campo: Campo, valor: string) => {
    setDatos((d) => ({ ...d, [campo]: valor }));
    setErrores((e) => ({ ...e, [campo]: undefined }));
  };

  const enviar = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formulario = e.currentTarget;
    setErrorGeneral(null);
    const encontrados = validar(datos);
    setErrores(encontrados);
    if (Object.keys(encontrados).length) {
      requestAnimationFrame(() => formulario.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
      return;
    }

    setEnviando(true);
    try {
      await registrarse({
        ...datos,
        nombres: datos.nombres.trim(),
        apellidos: datos.apellidos.trim(),
        correo: datos.correo.trim(),
        telefono: datos.telefono.trim(),
        numeroDocumento: limpiarDocumento(datos.numeroDocumento),
        pais: datos.tipoDocumento === "dpi" ? "Guatemala" : datos.pais.trim(),
      });
    } catch (err) {
      if (!(err instanceof ErrorSesion)) {
        setErrorGeneral("No se pudo conectar con el servidor. Intente de nuevo.");
      } else if (err.codigo === "correo_registrado") {
        setErrores({ correo: "Ya hay una cuenta con este correo. Inicie sesión en «Ya tengo cuenta»." });
      } else if (Object.keys(err.campos).length) {
        setErrores(err.campos as Errores);
      } else {
        setErrorGeneral(err.message);
      }
    } finally {
      setEnviando(false);
    }
  };

  return (
    <form onSubmit={enviar} noValidate className="grid gap-5 sm:grid-cols-2" aria-busy={enviando}>
      <CampoFlotante etiqueta="Nombres" error={errores.nombres}>
        {(p) => (
          <input {...p} required maxLength={100} autoComplete="given-name" placeholder=" "
                 value={datos.nombres} onChange={(e) => cambiar("nombres", e.target.value)} />
        )}
      </CampoFlotante>

      <CampoFlotante etiqueta="Apellidos" error={errores.apellidos}>
        {(p) => (
          <input {...p} required maxLength={100} autoComplete="family-name" placeholder=" "
                 value={datos.apellidos} onChange={(e) => cambiar("apellidos", e.target.value)} />
        )}
      </CampoFlotante>

      <CampoFlotante etiqueta="Correo" error={errores.correo}>
        {(p) => (
          <input {...p} type="email" required maxLength={255} autoComplete="email" placeholder=" "
                 value={datos.correo} onChange={(e) => cambiar("correo", e.target.value)} />
        )}
      </CampoFlotante>

      <CampoFlotante etiqueta="Teléfono" error={errores.telefono}>
        {(p) => (
          <input {...p} type="tel" required maxLength={20} autoComplete="tel" placeholder=" "
                 value={datos.telefono} onChange={(e) => cambiar("telefono", e.target.value)} />
        )}
      </CampoFlotante>

      <CampoFlotante etiqueta="Documento" flecha>
        {(p) => (
          <select {...p} value={datos.tipoDocumento}
                  onChange={(e) => cambiar("tipoDocumento", e.target.value as DatosRegistro["tipoDocumento"])}>
            <option value="dpi">DPI</option>
            <option value="pasaporte">Pasaporte</option>
          </select>
        )}
      </CampoFlotante>

      <CampoFlotante
        etiqueta={datos.tipoDocumento === "dpi" ? "Número de DPI" : "Número de pasaporte"}
        error={errores.numeroDocumento}
      >
        {(p) => (
          <input {...p} required maxLength={30} placeholder=" "
                 inputMode={datos.tipoDocumento === "dpi" ? "numeric" : "text"}
                 value={datos.numeroDocumento} onChange={(e) => cambiar("numeroDocumento", e.target.value)} />
        )}
      </CampoFlotante>

      {datos.tipoDocumento === "pasaporte" && (
        <div className="sm:col-span-2">
          <CampoFlotante etiqueta="País que emitió el pasaporte" error={errores.pais}>
            {(p) => (
              <input {...p} required maxLength={60} autoComplete="country-name" placeholder=" "
                     value={datos.pais} onChange={(e) => cambiar("pais", e.target.value)} />
            )}
          </CampoFlotante>
        </div>
      )}

      <div className="relative sm:col-span-2">
        <CampoFlotante etiqueta="Contraseña (mínimo 8 caracteres)" error={errores.contrasena}>
          {(p) => (
            <input {...p} type={verContrasena ? "text" : "password"} required minLength={8} maxLength={128}
                   autoComplete="new-password" placeholder=" " className={`${p.className} pr-12`}
                   value={datos.contrasena} onChange={(e) => cambiar("contrasena", e.target.value)} />
          )}
        </CampoFlotante>
        <BotonVerContrasena visible={verContrasena} alCambiar={setVerContrasena} />
      </div>

      {errorGeneral && (
        <p role="alert" className="flex items-start gap-2 rounded-boton bg-error/10 px-5 py-3 text-error sm:col-span-2">
          <i className="ti ti-alert-circle mt-0.5" aria-hidden="true" />
          {errorGeneral}
        </p>
      )}

      <div className="sm:col-span-2">
        <BotonFlecha type="submit" texto="Crear cuenta" textoCargando="Creando…" cargando={enviando} />
      </div>
    </form>
  );
}