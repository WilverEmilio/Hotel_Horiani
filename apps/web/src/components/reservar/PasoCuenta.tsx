import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { alCambiarSesion, cerrarSesion, recuperarSesion, type Perfil } from "../../lib/sesion";
import CuentaEntrar from "./CuentaEntrar";
import CuentaRegistro from "./CuentaRegistro";

type Modo = "entrar" | "registro";

interface Props {
  alCambiar: (perfil: Perfil | null) => void;
  invitacion?: string;
  avisoPersonal?: string;
}

const INVITACION = 'Para confirmar la reservación, entre con su cuenta o cree un nueva';
const AVISO_PERSONAL = 
  'Las cuentas del personal no pueden reservar desde la web. Cierre sesión y entre (o cree una cuenta) como cliente;' + 
  'para reservar a nombre de un huésped, use el panel administrativo'

const PESTANAS: { modo: Modo; texto: string }[] = [
  { modo: "entrar", texto: "Ya tengo cuenta" },
  { modo: "registro", texto: "Crear cuenta" },
];

export default function PasoCuenta({ alCambiar, invitacion = INVITACION, avisoPersonal = AVISO_PERSONAL }: Props) {
  const [perfil, setPerfil] = useState<Perfil | null | undefined>(undefined);
  const [modo, setModo] = useState<Modo>("entrar");

  useEffect(() => {
    const quitar = alCambiarSesion((p) => {
      setPerfil(p);
      alCambiar(p);
    });
    recuperarSesion().then((p) => {
      setPerfil(p);
      alCambiar(p);
    });
    return quitar;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (perfil === undefined) {
    return <div className="h-28 animate-pulse rounded-tarjeta bg-arena-100" aria-hidden="true" />;
  }

  if (perfil) {
    const nombre = [perfil.nombres, perfil.apellidos].filter(Boolean).join(" ") || perfil.correo;
    const esCliente = perfil.idCliente !== null;
    return (
      <div
        className={`flex flex-wrap items-center justify-between gap-4 rounded-tarjeta border p-5 ${
          esCliente ? "border-borde bg-arena-100/60" : "border-dorado-500 bg-dorado-500/10"
        }`}
      >
        <div className="flex items-center gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-full bg-marino-800 text-xl font-semibold text-white">
            {nombre.charAt(0).toUpperCase()}
          </span>
          <div>
            <p className="text-sm text-texto-suave">{esCliente ? "Reservará como" : "Sesión de personal del hotel"}</p>
            <p className="font-semibold text-marino-900">{nombre}</p>
            {esCliente && <p className="text-sm text-texto-suave">{perfil.correo}</p>}
          </div>
        </div>
        <button
          type="button"
          onClick={() => cerrarSesion()}
          className="text-sm font-medium text-marino-700 underline-offset-4 hover:underline"
        >
          {esCliente ? "No soy yo, cambiar de cuenta" : "Cerrar sesión"}
        </button>
        {!esCliente && (
          <p className="w-full text-sm text-texto">
            {invitacion}
          </p>
        )}
      </div>
    );
  }

  return (
    <div>
      <p className="mb-4 text-texto-suave">Para confirmar la reservación, entre con su cuenta o cree una nueva.</p>

      <div className="mb-6 inline-flex rounded-boton bg-arena-100 p-1" role="tablist" aria-label="Cuenta">
        {PESTANAS.map((p) => (
          <button
            key={p.modo}
            type="button"
            role="tab"
            aria-selected={modo === p.modo}
            onClick={() => setModo(p.modo)}
            className={`relative rounded-boton px-5 py-2 text-sm font-medium transition-colors ${
              modo === p.modo ? "text-white" : "text-marino-800 hover:text-marino-900"
            }`}
          >
            {modo === p.modo && (
              <motion.span layoutId="pestana-cuenta" className="absolute inset-0 rounded-boton bg-marino-800" />
            )}
            <span className="relative">{p.texto}</span>
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={modo}
          role="tabpanel"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.2 }}
        >
          {modo === "entrar" ? <CuentaEntrar /> : <CuentaRegistro />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}