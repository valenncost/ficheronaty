import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Download, LogOut } from "lucide-react";
import { api } from "@/lib/api";
import type { Estadisticas } from "@/lib/tipos";
import { hoyIso, mesActual, mesCorto, moverMes, nombreMes, plata, plataCorta } from "@/lib/util";
import { cn, ir } from "@/lib/navegacion";
import { Cargando, Encabezado, Pantalla, Tabs, orden } from "@/ui";

const COLOR_COBRADO = "#0f9c89";
const COLOR_COMPRAS = "#d47a26";

// Últimos 12 meses: lo que cobraste contra lo que gastaste en compras. Tocar un mes lo elige.
function Grafico({ serie, mes, elegir }: { serie: Estadisticas["serie"]; mes: string; elegir: (m: string) => void }) {
  const [hover, setHover] = useState<string | null>(null);
  const max = Math.max(1, ...serie.map((s) => Math.max(s.cobrado, s.gastado)));
  const paso = 10 ** Math.floor(Math.log10(max));
  const tope = Math.ceil(max / paso) * paso;
  const alto = 132;
  const marcado = serie.find((s) => s.mes === (hover || mes));
  const barra = (v: number) => (v > 0 ? Math.max(3, (v / tope) * alto) : 0);

  return (
    <div className="rounded-[20px] border border-linea bg-white p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[15px] font-semibold tracking-normal">Cobrado y compras por mes</h2>
        <span className="text-[12px] text-gris">12 meses</span>
      </div>
      <div className="mt-2 flex gap-4 text-[12.5px] text-gris">
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px]" style={{ background: COLOR_COBRADO }} />Cobraste</span>
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px]" style={{ background: COLOR_COMPRAS }} />Compras</span>
      </div>
      <div className="mt-2 h-[38px] text-[13px] text-gris" aria-live="polite">
        {marcado && (
          <>
            <span className="font-semibold text-tinta">{nombreMes(marcado.mes)}:</span> te quedó <span className="cifra font-semibold text-tinta">{plata(marcado.cobrado - marcado.gastado)}</span>
            <br />cobraste <span className="cifra">{plata(marcado.cobrado)}</span> · compras <span className="cifra">{plata(marcado.gastado)}</span>
          </>
        )}
      </div>
      <div className="relative mt-3" style={{ height: alto + 22 }}>
        {[1, 0.5, 0].map((f) => (
          <div key={f} className="absolute inset-x-0 flex items-center gap-2" style={{ top: alto - alto * f }}>
            <span className="h-px flex-1 bg-linea" />
            <span className="cifra w-14 shrink-0 text-right text-[10.5px] text-gris">{plataCorta(tope * f)}</span>
          </div>
        ))}
        <div className="absolute inset-y-0 left-0 right-16 flex items-end" onMouseLeave={() => setHover(null)}>
          {serie.map((s) => {
            const activo = s.mes === mes;
            return (
              <button
                key={s.mes} onClick={() => elegir(s.mes)} onMouseEnter={() => setHover(s.mes)} onFocus={() => setHover(s.mes)} onBlur={() => setHover(null)}
                aria-label={`${nombreMes(s.mes)}: cobraste ${plata(s.cobrado)}, compras ${plata(s.gastado)}`} aria-pressed={activo}
                className="flex h-full flex-1 flex-col items-center justify-end"
              >
                <span className={cn("flex w-full items-end justify-center gap-[2px] rounded-t-md px-[1px]", (activo || hover === s.mes) && "bg-menta/70")} style={{ height: alto }}>
                  <span className="llena block w-full max-w-3 rounded-t-[4px]" style={{ height: barra(s.cobrado), background: COLOR_COBRADO, transformOrigin: "bottom" }} />
                  <span className="llena block w-full max-w-3 rounded-t-[4px]" style={{ height: barra(s.gastado), background: COLOR_COMPRAS, transformOrigin: "bottom" }} />
                </span>
                <span className={cn("mt-1.5 h-4 text-[10.5px]", activo ? "font-semibold text-tinta" : "text-gris")}>{mesCorto(s.mes)}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function Tile({ titulo, valor, detalle, i }: { titulo: string; valor: string; detalle?: string; i: number }) {
  return (
    <div className="entra rounded-2xl border border-linea bg-white px-4 py-3" style={orden(i)}>
      <p className="text-[12px] text-gris">{titulo}</p>
      <p className="cifra mt-0.5 truncate text-[19px] font-semibold">{valor}</p>
      {detalle && <p className="mt-0.5 truncate text-[12px] text-gris">{detalle}</p>}
    </div>
  );
}

function Lista({ titulo, filas, vacio, i }: { titulo: string; filas: { clave: string | number; texto: string; valor: string; extra?: string; a?: string }[]; vacio: string; i: number }) {
  return (
    <section className="entra rounded-[20px] border border-linea bg-white p-4" style={orden(i)}>
      <h2 className="pb-1 text-[15px] font-semibold tracking-normal">{titulo}</h2>
      {filas.length === 0 && <p className="py-2 text-[14px] text-gris">{vacio}</p>}
      <ol>
        {filas.map((f, n) => (
          <li key={f.clave}>
            <button disabled={!f.a} onClick={() => f.a && ir(f.a)} className="flex w-full items-center gap-3 border-b border-linea py-2.5 text-left last:border-0 disabled:cursor-default">
              <span className="cifra w-4 text-[13px] font-semibold text-gris">{n + 1}</span>
              <span className="min-w-0 flex-1 truncate text-[15px]">{f.texto}</span>
              <span className="text-right">
                <span className="cifra block text-[15px] font-semibold">{f.valor}</span>
                {f.extra && <span className="block text-[11.5px] text-gris">{f.extra}</span>}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Numeros({ alSalir }: { alSalir: () => void }) {
  const [mes, setMes] = useState(() => sessionStorage.getItem("mes") || mesActual());
  const [datos, setDatos] = useState<Estadisticas | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    sessionStorage.setItem("mes", mes);
    setError("");
    api<Estadisticas>(`estadisticas?mes=${mes}&hoy=${hoyIso()}`).then(setDatos).catch((e) => setError(e.message));
  }, [mes]);

  async function salir() {
    await api("salir", { metodo: "POST" }).catch(() => {});
    alSalir();
  }

  const d = datos && datos.mes === mes ? datos : null;
  const esActual = mes === mesActual();
  const margen = d && d.vendido > 0 ? Math.round((d.ganancia / d.vendido) * 100) : null;

  return (
    <Pantalla conTabs>
      <Encabezado titulo="Números" logo />

      <div className="entra mx-5 flex items-center justify-between rounded-2xl border border-linea bg-white p-1" style={orden(1)}>
        <button onClick={() => setMes(moverMes(mes, -1))} aria-label="Mes anterior" className="grid size-11 place-items-center rounded-xl text-gris">
          <ChevronLeft className="size-5" aria-hidden />
        </button>
        <span className="text-[16px] font-semibold">{nombreMes(mes)}</span>
        <button onClick={() => setMes(moverMes(mes, 1))} disabled={esActual} aria-label="Mes siguiente" className="grid size-11 place-items-center rounded-xl text-gris disabled:opacity-30">
          <ChevronRight className="size-5" aria-hidden />
        </button>
      </div>

      {error && <p className="px-5 py-6 text-[15px] text-peligro">{error}</p>}
      {!d && !error && <Cargando filas={4} />}

      {d && (
        <div className="flex flex-col gap-3 px-5 pt-3">
          <div className="md:grid md:grid-cols-2 md:gap-3">
            <div className="flex flex-col gap-3">
              <div className="entra rounded-[22px] bg-agua px-5 py-5 text-white" style={orden(2)}>
                <p className="text-[13px] text-white/80">Te quedó en {nombreMes(mes).split(" ")[0].toLowerCase()}</p>
                <p className="cifra mt-1 text-[38px] font-bold leading-none tracking-tight">{plata(d.cobrado - d.gastado)}</p>
                <div className="mt-3 grid grid-cols-2 gap-3 border-t border-white/20 pt-3 text-[13px]">
                  <span><span className="block text-white/75">Cobraste de clientas</span><span className="cifra text-[16px] font-semibold">{plata(d.cobrado)}</span></span>
                  <button onClick={() => ir("/compras")} className="text-left"><span className="block text-white/75">Gastaste en compras</span><span className="cifra text-[16px] font-semibold">{plata(d.gastado)}</span></button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <Tile i={3} titulo="Vendiste" valor={plata(d.vendido)} detalle={d.clientas === 1 ? "a 1 clienta" : `a ${d.clientas} clientas`} />
                <Tile i={4} titulo="Ganancia por prendas" valor={d.costo > 0 ? plata(d.ganancia) : "—"} detalle={d.costo > 0 ? (margen != null ? `te quedás con el ${margen}%` : undefined) : "cargá el costo en cada venta"} />
                <Tile i={5} titulo="Ventas" valor={String(d.ventas)} detalle={d.ventas ? `${plata(d.vendido / d.ventas)} por venta` : undefined} />
                <Tile i={6} titulo="Prendas vendidas" valor={String(d.prendas)} />
              </div>

              <button onClick={() => ir("/cobros")} className="entra flex items-center justify-between rounded-2xl border border-alerta/30 bg-alerta-f px-4 py-3 text-left" style={orden(7)}>
                <span>
                  <span className="block text-[12px] text-[#7a4a22]">Te deben en total (hoy)</span>
                  <span className="cifra block text-[19px] font-semibold text-alerta">{plata(d.deuda.total)}</span>
                  {d.deuda.vencido > 0 && <span className="block text-[12px] font-medium text-peligro">{plata(d.deuda.vencido)} ya vencido</span>}
                  {d.falta_mes > 0 && <span className="block text-[12px] text-[#7a4a22]">{plata(d.falta_mes)} vencen en {nombreMes(mes).split(" ")[0].toLowerCase()}</span>}
                </span>
                <ChevronRight className="size-5 text-alerta" aria-hidden />
              </button>
            </div>

            <div className="mt-3 flex flex-col gap-3 md:mt-0">
              <div className="entra" style={orden(8)}>
                <Grafico serie={d.serie} mes={mes} elegir={setMes} />
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3 md:grid md:grid-cols-3">
            <Lista
              i={9} titulo="Las que más compraron" vacio="Este mes no hubo ventas."
              filas={d.top.map((t) => ({ clave: t.id, texto: t.nombre, valor: plata(t.total), extra: t.compras === 1 ? "1 compra" : `${t.compras} compras`, a: `/clienta/${t.id}` }))}
            />
            <Lista
              i={10} titulo="Las que más deben" vacio="Nadie te debe nada."
              filas={d.deudoras.map((t) => ({ clave: t.id, texto: t.nombre, valor: plata(t.debe), extra: t.vencido > 0.5 ? `${plata(t.vencido)} vencido` : "al día", a: `/clienta/${t.id}` }))}
            />
            <Lista
              i={11} titulo="Lo que más vendiste" vacio="Este mes no hubo ventas."
              filas={d.mas_vendido.map((t) => ({ clave: t.prenda, texto: t.prenda, valor: t.cantidad === 1 ? "1 unidad" : `${t.cantidad} unidades` }))}
            />
          </div>

          <div className="mt-2 flex flex-col gap-2 md:flex-row">
            <a href="/api/copia" download className="flex h-12 items-center justify-center gap-2 rounded-2xl border md:flex-1 border-linea bg-white text-[14px] font-semibold">
              <Download className="size-[18px] text-gris" aria-hidden /> Descargar copia de seguridad
            </a>
            <button onClick={salir} className="flex h-12 items-center justify-center gap-2 rounded-2xl text-[14px] md:flex-1 font-medium text-gris">
              <LogOut className="size-[18px]" aria-hidden /> Cerrar sesión
            </button>
          </div>
        </div>
      )}

      <Tabs />
    </Pantalla>
  );
}
