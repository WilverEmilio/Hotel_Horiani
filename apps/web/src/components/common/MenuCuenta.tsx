import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { alCambiarSesion, cerrarSesion, recuperarSesion, type Perfil} from "../../lib/sesion";

const MARCA = 'horiani_con_sesion';

function marcar(perfil: Perfil | null) {
    try {
        if(perfil) localStorage.setItem(MARCA, '1');
        else localStorage.removeItem(MARCA);
    } catch {
        /* navegación privada o almacenamiento bloqueado: solo se pierde el ahorro de peticiones */
    }
}

function tieneMarca(){
    try{
        return localStorage.getItem(MARCA) === '1';
    }catch {
        return true;
    }
}

export default function MenuCuenta() {
    const [perfil, setPerfil] = useState<Perfil | null>(null);
    const [abierto, setAbierto] = useState(false);
    const contenedor = useRef<HTMLDivElement>(null);
    const boton = useRef<HTMLButtonElement>(null);

    useEffect(() => {
    const quitar = alCambiarSesion((p) => {
      setPerfil(p);
      marcar(p);
    });
    if (tieneMarca()) {
      recuperarSesion().then((p) => {
        setPerfil(p);
        marcar(p);
      });
    }
    return quitar;
  }, []);
  useEffect(() => {
    if (!abierto) return;
    const alClic = (e: MouseEvent) => {
      if (!contenedor.current?.contains(e.target as Node)) setAbierto(false);
    };
    const alTecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAbierto(false);
        boton.current?.focus();
      }
    };
    document.addEventListener("click", alClic);
    document.addEventListener("keydown", alTecla);
    return () => {
      document.removeEventListener("click", alClic);
      document.removeEventListener("keydown", alTecla);
    };
  }, [abierto]);

  const claseIcono =
    "grid size-11 place-items-center rounded-full text-2xl text-white transition-colors hover:bg-white/10 " +
    "group-data-[solida=true]:text-marino-900 group-data-[solida=true]:hover:bg-marino-50";

  if (!perfil) {
    return (
      <a href="/mis-reservaciones" className={claseIcono} aria-label="Entrar a mi cuenta" title="Mi cuenta">
        <i className="ti ti-user-circle" aria-hidden="true" />
      </a>
    );
  }

  const nombre = [perfil.nombres, perfil.apellidos].filter(Boolean).join(" ") || perfil.correo;
  const esCliente = perfil.idCliente !== null;

  return (
    <div ref={contenedor} className="relative">
      <button
        ref={boton}
        type="button"
        onClick={() => setAbierto((a) => !a)}
        aria-expanded={abierto}
        aria-haspopup="menu"
        aria-label={`Cuenta de ${nombre}`}
        className="grid size-10 place-items-center rounded-full bg-acento text-base font-semibold text-marino-950 ring-2
                   ring-white/40 transition hover:bg-acento-hover group-data-[solida=true]:ring-marino-100"
      >
        {nombre.charAt(0).toUpperCase()}
      </button>

      <AnimatePresence>
        {abierto && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 top-full mt-3 w-64 origin-top-right overflow-hidden rounded-tarjeta border border-borde
                       bg-superficie shadow-elevada"
          >
            <div className="border-b border-borde px-4 py-3">
              <p className="truncate font-semibold text-marino-900">{nombre}</p>
              <p className="truncate text-sm text-texto-suave">{perfil.correo}</p>
            </div>
            {esCliente && (
              <a role="menuitem" href="/mis-reservaciones" className="flex items-center gap-3 px-4 py-3 text-texto hover:bg-arena-100">
                <i className="ti ti-calendar-event text-lg text-marino-700" aria-hidden="true" />
                Mis reservaciones
              </a>
            )}
            <button
              role="menuitem"
              type="button"
              onClick={() => {
                setAbierto(false);
                cerrarSesion();
              }}
              className="flex w-full items-center gap-3 px-4 py-3 text-left text-texto hover:bg-arena-100"
            >
              <i className="ti ti-logout text-lg text-marino-700" aria-hidden="true" />
              Cerrar sesión
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}