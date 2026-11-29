import { useEffect, useMemo, useState } from "react";
import { Download, HandCoins, LogOut, MoreHorizontal, Search, UserPlus } from "lucide-react";
import { api } from "@/lib/api";
import type { ClientaResumen } from "@/lib/tipos";
import { fechaCorta, letraDe, ordenar, plata, sinTildes } from "@/lib/util";
import { cn, ir } from "@/lib/navegacion";
import { ANCHO, Cargando, Encabezado, Inicial, Pantalla, Tabs, orden } from "@/ui";

const LETRAS = "ABCDEFGHIJKLMNÑOPQRSTUVWXYZ".split("");

export function Clientas({ alSalir }: { alSalir: () => void }) {
  const [clientas, setClientas] = useState<ClientaResumen[] | null>(null);
  const [error, setError] = useState("");
  const [buscar, setBuscar] = useState("");
  const [letra, setLetra] = useState<string | null>(() => sessionStorage.getItem("letra"));
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    api<ClientaResumen[]>("clientas").then((c) => setClientas(ordenar(c))).catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    if (letra) sessionStorage.setItem("letra", letra); else sessionStorage.removeItem("letra");
  }, [letra]);

  const conLetra = useMemo(() => new Set((clientas || []).map((c) => letraDe(c.nombre))), [clientas]);

  const lista = useMemo(() => {
    if (!clientas) return [];
    const q = sinTildes(buscar.trim().toLowerCase());
    if (q) return clientas.filter((c) => sinTildes(c.nombre.toLowerCase()).includes(q) || c.telefono.replace(/\D/g, "").includes(q.replace(/\D/g, "") || "—"));
    if (letra) return clientas.filter((c) => letraDe(c.nombre) === letra);
    return clientas;
  }, [clientas, buscar, letra]);

  // Agrupa por letra para mostrar los títulos A, B, C…
  const grupos = useMemo(() => {
    const g: { letra: string; items: ClientaResumen[] }[] = [];
    for (const c of lista) {
      const l = letraDe(c.nombre);
      if (!g.length || g[g.length - 1].letra !== l) g.push({ letra: l, items: [] });
      g[g.length - 1].items.push(c);
    }
    return g;
  }, [lista]);

  async function salir() {
    await api("salir", { metodo: "POST" }).catch(() => {});
    alSalir();
  }

  return (
    <Pantalla conTabs>
      <Encabezado
        titulo="Clientas"
        bajada={clientas ? (clientas.length === 1 ? "1 clienta" : `${clientas.length} clientas`) : undefined}
        logo
        derecha={
          <>
            <button onClick={() => ir("/deuda")} className="flex h-10 items-center gap-1.5 rounded-full border border-linea bg-white px-3.5 text-[13px] font-semibold">
              <HandCoins className="size-4 text-alerta" aria-hidden /> Anotar deuda
            </button>
            <div className="relative">
              <button onClick={() => setMenu((m) => !m)} aria-label="Más opciones" aria-expanded={menu} className="grid size-10 place-items-center rounded-full border border-linea bg-white">
                <MoreHorizontal className="size-5" aria-hidden />
              </button>
              {menu && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setMenu(false)} />
                  <div className="despliega absolute right-0 top-12 z-40 w-56 origin-top-right overflow-hidden rounded-2xl border border-linea bg-white shadow-[0_12px_32px_rgba(30,26,28,.14)]">
                    <a href="/api/copia" download className="flex h-12 items-center gap-3 px-4 text-[15px]" onClick={() => setMenu(false)}>
                      <Download className="size-[18px] text-gris" aria-hidden /> Descargar copia
                    </a>
                    <button onClick={salir} className="flex h-12 w-full items-center gap-3 border-t border-linea px-4 text-[15px]">
                      <LogOut className="size-[18px] text-gris" aria-hidden /> Cerrar sesión
                    </button>
                  </div>
                </>
              )}
            </div>
          </>
        }
      />

      <div className="entra px-5 md:max-w-xl" style={orden(2)}>
        <label className="flex h-12 items-center gap-2.5 rounded-2xl border border-linea bg-white px-4 focus-within:border-agua">
          <Search className="size-[18px] text-gris" aria-hidden />
          <span className="sr-only">Buscar clienta</span>
          <input
            value={buscar} onChange={(e) => setBuscar(e.target.value)} type="search" placeholder="Buscar por nombre o teléfono…"
            className="h-full w-full bg-transparent text-[16px] outline-none focus-visible:outline-none placeholder:text-gris/70"
          />
        </label>
      </div>

      {!buscar && (
        <div style={orden(3)} className="entra sin-barra mt-3 flex gap-1.5 overflow-x-auto px-5 pb-1 md:flex-wrap md:overflow-visible" role="group" aria-label="Letra">
          <button
            onClick={() => setLetra(null)} aria-pressed={!letra}
            className={cn("h-9 shrink-0 rounded-[11px] border px-3 text-[14px] font-semibold", !letra ? "border-tinta bg-tinta text-white" : "border-linea bg-white text-gris")}
          >Todas</button>
          {LETRAS.map((l) => {
            const hay = conLetra.has(l);
            return (
              <button
                key={l} onClick={() => setLetra(letra === l ? null : l)} disabled={!hay} aria-pressed={letra === l}
                className={cn(
                  "h-9 w-9 shrink-0 rounded-[11px] border text-[14px] font-semibold transition-colors",
                  letra === l ? "border-tinta bg-tinta text-white" : "border-linea bg-white text-gris",
                  !hay && "opacity-35",
                )}
              >{l}</button>
            );
          })}
        </div>
      )}

      {error && <p className="px-5 py-6 text-[15px] text-[#a33a3a]">{error}</p>}
      {!clientas && !error && <Cargando />}

      {clientas && clientas.length === 0 && (
        <div className="entra mx-5 mt-8 rounded-3xl border border-linea bg-white px-6 py-10 text-center">
          <UserPlus className="mx-auto size-8 text-agua" aria-hidden />
          <p className="mt-3 text-[20px] font-bold tracking-tight">Todavía no hay clientas</p>
          <p className="mt-2 text-[15px] text-gris">Cargá la primera y empezá a anotar lo que te compra.</p>
        </div>
      )}

      {clientas && clientas.length > 0 && lista.length === 0 && (
        <p className="px-5 py-10 text-center text-[15px] text-gris">No hay ninguna clienta con "{buscar}".</p>
      )}

      {grupos.map((g, ng) => (
        <section key={g.letra}>
          <h2 style={orden(4 + ng)} className="entra px-5 pb-1 pt-5 text-[13px] font-semibold tracking-normal text-agua">{g.letra}</h2>
          <ul className="md:grid md:grid-cols-2 md:gap-x-6 md:px-5">
            {g.items.map((c, n) => {
                            return (
                <li key={c.id} className="entra" style={orden(4 + ng + n)}>
                  <button onClick={() => ir(`/clienta/${c.id}`)} className="flex w-full items-center gap-3 border-b border-linea px-5 py-3 text-left transition-[background-color,transform] duration-150 active:scale-[0.99] active:bg-menta/50 md:rounded-xl md:px-3 md:hover:bg-menta/40">
                    <Inicial nombre={c.nombre} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[16px] font-medium">{c.nombre}</span>
                      <span className="block truncate text-[13px] text-gris">
                        {c.ultima ? `${c.compras === 1 ? "1 compra" : `${c.compras} compras`} · última ${fechaCorta(c.ultima)}` : "Sin compras todavía"}
                      </span>
                    </span>
                    {c.a_prueba > 0 && <span className="shrink-0 rounded-full bg-menta px-2.5 py-1 text-[12px] font-semibold text-agua">A prueba</span>}
                    {c.debe > 0.5 && <span className="cifra shrink-0 rounded-full bg-alerta-f px-2.5 py-1 text-[12px] font-semibold text-alerta">Debe {plata(c.debe)}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <div className="pointer-events-none fixed inset-x-0 bottom-[92px] z-20">
        <div className={cn("mx-auto flex justify-end gap-2 px-5 md:px-9", ANCHO)}>
          <button onClick={() => ir("/clienta/nueva")} className="pointer-events-auto flex h-14 items-center gap-1.5 rounded-full border border-linea bg-white px-5 text-[15px] font-semibold shadow-[0_8px_20px_rgba(20,34,32,.12)] transition-transform active:scale-[0.97]">
            <UserPlus className="size-[18px]" aria-hidden /> Clienta
          </button>
          <button onClick={() => ir("/venta")} className="pointer-events-auto flex h-14 items-center gap-2 rounded-full bg-agua px-6 text-[15px] font-semibold text-white shadow-[0_10px_24px_rgba(31,143,128,.35)] transition-transform active:scale-[0.97]">
            <span className="text-[20px] leading-none">+</span> Nueva venta
          </button>
        </div>
      </div>
      <Tabs />
    </Pantalla>
  );
}
