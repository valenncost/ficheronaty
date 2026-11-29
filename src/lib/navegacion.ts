import { useSyncExternalStore } from "react";

// Navegación simple con el # de la URL (funciona igual en celu instalado como app)
const leer = () => (window.location.hash.replace(/^#/, "") || "/");
const suscribir = (f: () => void) => { window.addEventListener("hashchange", f); return () => window.removeEventListener("hashchange", f); };

export const useRuta = () => useSyncExternalStore(suscribir, leer, leer);
export const ir = (ruta: string, reemplazar = false) => {
  if (reemplazar) window.location.replace(`#${ruta}`);
  else window.location.hash = ruta;
  window.scrollTo(0, 0);
};

export const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
