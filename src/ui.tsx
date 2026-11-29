import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { BarChart3, ChevronLeft, ShoppingBag, Users, Wallet, X } from "lucide-react";
import { cn, ir, useRuta } from "@/lib/navegacion";
import { fechaLarga, sumarDias, sumarMes } from "@/lib/util";

// ---------- estructura ----------

export const ANCHO = "max-w-lg md:max-w-3xl lg:max-w-5xl";

export function Pantalla({ children, conTabs = false, angosta = false, className }: { children: ReactNode; conTabs?: boolean; angosta?: boolean; className?: string }) {
  return (
    <div className={cn("mx-auto min-h-svh w-full bg-fondo md:px-4", angosta ? "max-w-lg" : ANCHO, conTabs ? "pb-44" : "pb-32", className)}>
      {children}
    </div>
  );
}

export function Volver({ a, texto }: { a: string; texto: string }) {
  return (
    <button onClick={() => ir(a)} className="-ml-1 flex h-11 items-center gap-0.5 pr-3 text-[15px] font-medium text-agua">
      <ChevronLeft className="size-5" aria-hidden />
      {texto}
    </button>
  );
}

export function Encabezado({ titulo, bajada, logo, derecha }: { titulo: string; bajada?: string; logo?: boolean; derecha?: ReactNode }) {
  return (
    <header className="px-5 pb-4 pt-[max(env(safe-area-inset-top),14px)]">
      {(logo || derecha) && (
        <div className="mb-3 flex h-11 items-center">
          {logo && <Logo />}
          {derecha && <div className="ml-auto flex shrink-0 items-center gap-2">{derecha}</div>}
        </div>
      )}
      <h1 className="entra text-[30px] leading-tight">{titulo}</h1>
      {bajada && <p className="entra mt-0.5 text-[14px] text-gris" style={{ "--i": 1 } as CSSProperties}>{bajada}</p>}
    </header>
  );
}

export function Tabs() {
  const ruta = useRuta();
  const enCobros = ruta.startsWith("/cobros");
  const enNumeros = ruta.startsWith("/numeros");
  const enCompras = ruta.startsWith("/compras");
  const tab = (activo: boolean, a: string, Icono: typeof Users, texto: string) => (
    <button
      onClick={() => ir(a)}
      aria-current={activo ? "page" : undefined}
      className={cn("flex flex-1 flex-col items-center gap-1 pt-2.5 text-[12px] font-medium transition-colors", activo ? "text-agua" : "text-gris")}
    >
      <Icono className="size-6" strokeWidth={activo ? 2.2 : 1.8} aria-hidden />
      {texto}
    </button>
  );
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-linea bg-white/95 pb-[max(env(safe-area-inset-bottom),10px)] backdrop-blur" aria-label="Secciones">
      <div className={cn("mx-auto flex", ANCHO)}>
        {tab(!enCobros && !enNumeros && !enCompras, "/", Users, "Clientas")}
        {tab(enCobros, "/cobros", Wallet, "Cobros")}
        {tab(enCompras, "/compras", ShoppingBag, "Compras")}
        {tab(enNumeros, "/numeros", BarChart3, "Números")}
      </div>
    </nav>
  );
}

// Marca: círculo verde agua con la N
export function Logo({ grande }: { grande?: boolean }) {
  return (
    <span className={cn("crece flex shrink-0 items-center gap-2.5", grande && "flex-col gap-3")}>
      <span aria-hidden className={cn("grid place-items-center rounded-full bg-agua font-bold text-white", grande ? "size-24 text-[44px]" : "size-11 text-[20px]")}>N</span>
      <span className={cn("font-bold leading-none tracking-tight", grande ? "text-[26px]" : "text-[19px] max-[380px]:hidden")}>Fichero Naty</span>
    </span>
  );
}

// ---------- controles ----------

export function Boton({
  children, onClick, variante = "tinta", tipo = "button", disabled, className, cargando,
}: {
  children: ReactNode; onClick?: () => void; variante?: "tinta" | "menta" | "borde" | "peligro";
  tipo?: "button" | "submit"; disabled?: boolean; className?: string; cargando?: boolean;
}) {
  const estilos = {
    tinta: "bg-tinta text-white",
    menta: "bg-menta text-agua",
    borde: "border border-linea bg-white text-tinta",
    peligro: "border border-linea bg-white text-peligro",
  }[variante];
  return (
    <button
      type={tipo}
      onClick={onClick}
      disabled={disabled || cargando}
      className={cn(
        "flex h-12 items-center justify-center gap-2 rounded-2xl px-5 text-[15px] font-semibold transition-[transform,opacity] duration-150 ease-[var(--ease-salida)] active:scale-[0.97] disabled:opacity-50",
        estilos, className,
      )}
    >
      {cargando ? "Guardando…" : children}
    </button>
  );
}

export function BotonFlotante({ children, onClick, conTabs = true }: { children: ReactNode; onClick: () => void; conTabs?: boolean }) {
  return (
    <div className={cn("pointer-events-none fixed inset-x-0 z-20", conTabs ? "bottom-[92px]" : "bottom-6")}>
      <div className={cn("mx-auto flex justify-end px-5 md:px-9", ANCHO)}>
        <button
          onClick={onClick}
          className="pointer-events-auto flex h-14 items-center gap-2 rounded-full bg-tinta px-6 text-[15px] font-semibold text-white shadow-[0_10px_24px_rgba(30,26,28,.28)] transition-transform duration-150 ease-[var(--ease-salida)] active:scale-[0.97]"
        >
          {children}
        </button>
      </div>
    </div>
  );
}

export function Campo({ etiqueta, children, ayuda }: { etiqueta: string; children: ReactNode; ayuda?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-medium text-gris">{etiqueta}</span>
      {children}
      {ayuda && <span className="mt-1.5 block text-[12.5px] text-gris">{ayuda}</span>}
    </label>
  );
}

export const claseInput =
  "h-12 w-full rounded-2xl border border-linea bg-white px-4 text-[16px] outline-none transition-colors placeholder:text-gris/70 focus:border-agua";

export function MensajeError({ texto }: { texto: string }) {
  if (!texto) return null;
  return <p role="alert" className="rounded-2xl bg-peligro-f px-4 py-3 text-[14px] text-peligro">{texto}</p>;
}

// Hoja que sube desde abajo (para elegir productos, compras, ajustes); al cerrar baja.
export function Hoja({ abierta, alCerrar, titulo, children }: { abierta: boolean; alCerrar: () => void; titulo: string; children: ReactNode }) {
  const [montada, setMontada] = useState(abierta);
  if (abierta && !montada) setMontada(true);
  useEffect(() => {
    if (abierta || !montada) return;
    const t = window.setTimeout(() => setMontada(false), 230);
    return () => clearTimeout(t);
  }, [abierta, montada]);
  useEffect(() => {
    if (!abierta) return;
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && alCerrar();
    window.addEventListener("keydown", tecla);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", tecla); document.body.style.overflow = ""; };
  }, [abierta, alCerrar]);
  if (!montada) return null;
  const saliendo = !abierta;
  return (
    <div className={cn("fixed inset-0 z-50", saliendo && "pointer-events-none")} role="dialog" aria-modal="true" aria-label={titulo}>
      <div className={cn("absolute inset-0 bg-black/35", saliendo ? "animate-[desaparecer_220ms_ease-in_both]" : "animate-[aparecer_200ms_var(--ease-salida)]")} onClick={alCerrar} />
      <div className={cn(
        "absolute inset-x-0 bottom-0 mx-auto flex max-h-[88svh] max-w-lg flex-col rounded-t-[28px] bg-fondo pb-[max(env(safe-area-inset-bottom),16px)] md:bottom-auto md:top-1/2 md:-translate-y-1/2 md:rounded-[28px]",
        saliendo ? "animate-[bajar_220ms_ease-in_both] md:animate-[desaparecer_180ms_ease-in_both]" : "animate-[subir_340ms_var(--ease-cajon)] md:animate-[crecer_260ms_var(--ease-salida)]",
      )}>
        <div className="flex items-center justify-between px-5 pb-2 pt-4">
          <h2 className="text-[20px]">{titulo}</h2>
          <button onClick={alCerrar} aria-label="Cerrar" className="grid size-11 place-items-center rounded-full text-gris">
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <div className="overflow-y-auto px-5 pb-2">{children}</div>
      </div>
    </div>
  );
}

// Aviso chiquito abajo ("Visita guardada")
let mostrarAviso: (t: string) => void = () => {};
export const avisar = (t: string) => mostrarAviso(t);
export function Avisos() {
  const [texto, setTexto] = useState("");
  useEffect(() => {
    let t: number;
    mostrarAviso = (s) => { setTexto(s); clearTimeout(t); t = window.setTimeout(() => setTexto(""), 2600); };
  }, []);
  if (!texto) return null;
  return (
    <div role="status" className="fixed bottom-[104px] left-1/2 z-[60] rounded-full bg-tinta px-5 py-3 text-[14px] font-medium text-white shadow-lg animate-[aviso_220ms_var(--ease-salida)]">
      {texto}
    </div>
  );
}

// Mientras carga: filas grises que brillan, con la forma de lo que viene
export function Cargando({ filas = 5 }: { filas?: number }) {
  return (
    <div className="px-5 pt-3" role="status" aria-label="Cargando">
      {Array.from({ length: filas }, (_, i) => (
        <div key={i} className="flex items-center gap-3 border-b border-linea py-3" style={{ opacity: 1 - i * 0.14 }}>
          <span className="esqueleto size-[42px] shrink-0 rounded-full" />
          <span className="flex-1">
            <span className="esqueleto block h-3.5 rounded-full" style={{ width: `${62 - (i % 3) * 12}%` }} />
            <span className="esqueleto mt-2 block h-3 w-1/3 rounded-full" />
          </span>
        </div>
      ))}
    </div>
  );
}

// Ficha cargando: círculo grande, nombre y tarjetas
export function CargandoFicha() {
  return (
    <div className="px-5 pt-[max(env(safe-area-inset-top),16px)]" role="status" aria-label="Cargando">
      <span className="esqueleto block h-4 w-20 rounded-full" />
      <div className="mt-6 flex items-center gap-3.5">
        <span className="esqueleto size-[60px] rounded-full" />
        <span className="flex-1"><span className="esqueleto block h-5 w-1/2 rounded-full" /><span className="esqueleto mt-2 block h-3.5 w-1/3 rounded-full" /></span>
      </div>
      <span className="esqueleto mt-5 block h-12 rounded-2xl" />
      <div className="mt-3 grid grid-cols-2 gap-2.5"><span className="esqueleto h-[68px] rounded-2xl" /><span className="esqueleto h-[68px] rounded-2xl" /></div>
      <span className="esqueleto mt-6 block h-32 rounded-[20px] opacity-70" />
    </div>
  );
}

export const orden = (i: number) => ({ "--i": i }) as CSSProperties;

export function Punto({ color }: { color: string }) {
  return <span className="inline-block size-4 shrink-0 rounded-full shadow-[inset_0_0_0_1px_rgba(0,0,0,.08)]" style={{ background: color }} />;
}

export function Inicial({ nombre, grande }: { nombre: string; grande?: boolean }) {
  const ini = nombre.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() || "").join("");
  return (
    <span className={cn("grid shrink-0 place-items-center rounded-full bg-menta font-semibold text-agua", grande && "crece", grande ? "size-[60px] text-[20px]" : "size-[42px] text-[15px]")}>
      {ini}
    </span>
  );
}

export function IconoWhatsApp() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden>
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.2c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.5-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.4.6-.4.4c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1.1c.2-.3.4-.2.7-.1l1.9.9c.3.1.5.2.5.3.1.2.1.7-.1 1.3z" />
    </svg>
  );
}

// Para cuándo tiene que pagar: atajos (7 días, 15 días, 1 mes) o una fecha a elección
export type ModoVence = "7" | "15" | "mes" | "otra";
export const calcularVence = (desde: string, modo: ModoVence, otra: string) =>
  modo === "7" ? sumarDias(desde, 7) : modo === "15" ? sumarDias(desde, 15) : modo === "mes" ? sumarMes(desde) : otra;

export function SelectorVence({ desde, modo, otra, cambiar, titulo }: {
  desde: string; modo: ModoVence; otra: string; titulo: string;
  cambiar: (modo: ModoVence, otra: string) => void;
}) {
  const vence = calcularVence(desde, modo, otra);
  const chip = (m: ModoVence, t: string) => (
    <button
      type="button" onClick={() => cambiar(m, m === "otra" ? otra || sumarDias(desde, 5) : otra)} aria-pressed={modo === m}
      className={cn("h-10 rounded-[12px] border text-[13.5px] font-semibold transition-colors", modo === m ? "border-agua bg-white text-agua" : "border-transparent bg-white/60 text-gris")}
    >{t}</button>
  );
  return (
    <div>
      <p className="mb-2 text-[13px] font-medium text-[#2f4a45]">{titulo}</p>
      <div className="grid grid-cols-4 gap-1.5" role="group" aria-label={titulo}>
        {chip("7", "7 días")}
        {chip("15", "15 días")}
        {chip("mes", "1 mes")}
        {chip("otra", "Otra")}
      </div>
      {modo === "otra" ? (
        <input type="date" className={cn(claseInput, "despliega mt-2")} value={otra} min={desde} onChange={(e) => cambiar("otra", e.target.value)} aria-label="Fecha en que tiene que pagar" />
      ) : (
        vence && <p className="mt-1.5 text-[12.5px] text-gris">Vence el {fechaLarga(vence)}</p>
      )}
    </div>
  );
}
