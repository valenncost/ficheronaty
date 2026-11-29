import { useEffect, useMemo, useState } from "react";
import { Check, ChevronRight, HandCoins, PartyPopper, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import type { Cobro, Forma, Pago } from "@/lib/tipos";
import {
  conPuntos, cuandoVence, destinoLink, diasEntre, fechaCorta, fechaLarga, hoyIso, leerPlata, linkWhatsApp, mensajeRecordatorio,
  plata, saldo, textoCuota, textoForma,
} from "@/lib/util";
import { cn, ir } from "@/lib/navegacion";
import { Boton, Campo, Cargando, Encabezado, Hoja, IconoWhatsApp, Inicial, MensajeError, Pantalla, Tabs, avisar, claseInput, orden } from "@/ui";

// Lo que necesita la hoja para mostrar y cobrar una mitad
export type CobroHoja = {
  id: number; numero: number; monto: number; vence: string; pagado: number;
  venta_fecha: string; nombre: string; telefono: string; pagos?: Pago[]; tipo?: "venta" | "deuda" | "borrador"; debeTotal?: number;
};

export function SelectorForma({ valor, cambiar }: { valor: Forma; cambiar: (f: Forma) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2" role="group" aria-label="Forma de pago">
      {(["efectivo", "transferencia"] as const).map((f) => (
        <button
          key={f} type="button" onClick={() => cambiar(valor === f ? "" : f)} aria-pressed={valor === f}
          className={cn("h-11 rounded-2xl border text-[14px] font-semibold transition-colors", valor === f ? "border-agua bg-menta text-agua" : "border-linea bg-white text-gris")}
        >{textoForma(f)}</button>
      ))}
    </div>
  );
}

// Hoja para cobrar una mitad: todo, una parte, recordar por WhatsApp o cambiar fecha/monto
export function HojaCobro({ cobro, alCerrar, alCambiar }: { cobro: CobroHoja | null; alCerrar: () => void; alCambiar: () => void }) {
  const [ultimo, setUltimo] = useState<CobroHoja | null>(cobro);
  if (cobro && cobro !== ultimo) setUltimo(cobro);
  const actual = cobro || ultimo;
  const [forma, setForma] = useState<Forma>("");
  const [parte, setParte] = useState("");
  const [editar, setEditar] = useState(false);
  const [vence, setVence] = useState("");
  const [monto, setMonto] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (!cobro) return;
    setForma(""); setParte(""); setEditar(false); setError(""); setEnviando(false);
    setVence(cobro.vence); setMonto(conPuntos(String(Math.round(cobro.monto))));
  }, [cobro?.id]);

  if (!actual) return null;
  const c: CobroHoja = actual;
  const falta = saldo(c);

  async function hacer(f: () => Promise<unknown>, aviso: string) {
    setError(""); setEnviando(true);
    try {
      await f();
      avisar(aviso);
      alCambiar();
      alCerrar();
    } catch (e) {
      setError((e as Error).message);
    }
    setEnviando(false);
  }

  const cobrar = (cuanto?: number) =>
    hacer(() => api(`cuotas/${c.id}/pago`, { datos: { monto: cuanto, fecha: hoyIso(), forma } }), cuanto && cuanto < falta ? "Pago anotado" : "Cobrado");

  function cobrarParte() {
    const n = leerPlata(parte);
    if (!(n > 0)) return setError("Poné cuánto te pagó.");
    if (n > falta) return setError(`Falta cobrar ${plata(falta)}; no puede ser más que eso.`);
    cobrar(Math.round(n));
  }

  function guardarCambios() {
    const n = leerPlata(monto);
    if (!vence) return setError("Elegí la fecha.");
    if (!(n >= 0)) return setError("Poné el monto.");
    hacer(() => api(`cuotas/${c.id}`, { metodo: "PUT", datos: { vence, monto: Math.round(n) } }), "Cambios guardados");
  }

  function borrarPago(p: Pago) {
    if (!confirm(`¿Borrar el pago de ${plata(p.monto)} del ${fechaLarga(p.fecha)}? Vuelve a quedar pendiente.`)) return;
    hacer(() => api(`pagos/${p.id}`, { metodo: "DELETE" }), "Pago borrado");
  }

  const debeTotal = Math.max(c.debeTotal ?? 0, falta);
  const wa = falta > 0 ? linkWhatsApp(c.telefono, mensajeRecordatorio(c.nombre, debeTotal)) : null;
  const vencido = falta > 0 && diasEntre(hoyIso(), c.vence) < 0;

  return (
    <Hoja abierta={!!cobro} alCerrar={alCerrar} titulo={`${c.tipo === "deuda" ? "Deuda" : textoCuota(c.numero)} · ${c.nombre.split(" ")[0]}`}>
      <div className="rounded-[20px] border border-linea bg-white px-4 py-4">
        <p className="text-[13px] text-gris">{falta > 0 ? "Falta cobrar" : "Pagado"}</p>
        <p className="cifra mt-0.5 text-[32px] font-bold leading-none tracking-tight">{plata(falta > 0 ? falta : c.monto)}</p>
        <p className={cn("mt-2 text-[13.5px]", vencido ? "font-semibold text-peligro" : "text-gris")}>
          {falta > 0 ? cuandoVence(c.vence) : "No debe nada de este pago"}
          {c.pagado > 0 && falta > 0 && ` · ya te dio ${plata(c.pagado)} de ${plata(c.monto)}`}
        </p>
        <p className="mt-1 text-[13px] text-gris">{c.tipo === "deuda" ? "Deuda anotada el" : "Compra del"} {fechaLarga(c.venta_fecha)}</p>
      </div>

      {falta > 0 && (
        <div className="mt-4 flex flex-col gap-3">
          <SelectorForma valor={forma} cambiar={setForma} />
          <Boton onClick={() => cobrar()} cargando={enviando}><Check className="size-5" aria-hidden /> Cobrado · {plata(falta)}</Boton>

          <div className="flex gap-2">
            <label className="flex-1">
              <span className="sr-only">Te pagó una parte</span>
              <input className={claseInput} value={parte} onChange={(e) => setParte(conPuntos(e.target.value))} inputMode="numeric" placeholder="Te pagó una parte: $" />
            </label>
            <Boton variante="borde" onClick={cobrarParte} disabled={enviando || !parte}>Anotar</Boton>
          </div>

          {wa && (
            <a href={wa} target={destinoLink(wa)} rel="noopener" className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-wa text-[15px] font-semibold text-white transition-transform active:scale-[0.98]">
              <IconoWhatsApp /> Pasarle el saldo · {plata(debeTotal)}
            </a>
          )}
        </div>
      )}

      <MensajeError texto={error} />

      {c.pagos && c.pagos.length > 0 && (
        <div className="mt-5">
          <h3 className="pb-1.5 text-[14px] font-semibold">Pagos</h3>
          <ul className="overflow-hidden rounded-2xl border border-linea bg-white">
            {c.pagos.map((p) => (
              <li key={p.id} className="flex items-center gap-3 border-b border-linea px-4 py-2.5 last:border-0">
                <span className="min-w-0 flex-1">
                  <span className="cifra block text-[15px] font-semibold">{plata(p.monto)}</span>
                  <span className="block text-[12.5px] text-gris">{fechaLarga(p.fecha)}{p.forma && ` · ${textoForma(p.forma)}`}</span>
                </span>
                <button onClick={() => borrarPago(p)} aria-label={`Borrar pago de ${plata(p.monto)}`} className="grid size-10 place-items-center rounded-xl text-gris">
                  <Trash2 className="size-[17px]" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4 pb-2">
        {!editar ? (
          <button onClick={() => setEditar(true)} className="h-11 w-full text-[14px] font-medium text-agua">Cambiar fecha o monto</button>
        ) : (
          <div className="despliega flex flex-col gap-3 rounded-[20px] border border-linea bg-white p-4">
            <div className="grid grid-cols-2 gap-2.5">
              <Campo etiqueta="Vence">
                <input type="date" className={claseInput} value={vence} onChange={(e) => setVence(e.target.value)} />
              </Campo>
              <Campo etiqueta="Monto de este pago">
                <input className={claseInput} value={monto} onChange={(e) => setMonto(conPuntos(e.target.value))} inputMode="numeric" />
              </Campo>
            </div>
            <Boton variante="menta" onClick={guardarCambios} cargando={enviando}>Guardar cambios</Boton>
          </div>
        )}
      </div>
    </Hoja>
  );
}

// ---------- pantalla Cobros ----------

export function Cobros() {
  const [cobros, setCobros] = useState<Cobro[] | null>(null);
  const [error, setError] = useState("");
  const [abierto, setAbierto] = useState<Cobro | null>(null);

  const cargar = () => api<Cobro[]>("cobros").then(setCobros).catch((e) => setError(e.message));
  useEffect(() => { cargar(); }, []);

  const grupos = useMemo(() => {
    const hoy = hoyIso();
    const g = { vencidos: [] as Cobro[], semana: [] as Cobro[], proximos: [] as Cobro[] };
    for (const c of cobros || []) {
      const d = diasEntre(hoy, c.vence);
      if (d < 0) g.vencidos.push(c);
      else if (d <= 7) g.semana.push(c);
      else g.proximos.push(c);
    }
    return g;
  }, [cobros]);

  const total = (l: Cobro[]) => l.reduce((s, c) => s + saldo(c), 0);
  const debePorClienta = useMemo(() => {
    const m = new Map<number, number>();
    for (const c of cobros || []) m.set(c.clienta_id, (m.get(c.clienta_id) || 0) + saldo(c));
    return m;
  }, [cobros]);
  const deuda = total(cobros || []);

  const seccion = (titulo: string, lista: Cobro[], tono: "peligro" | "alerta" | "gris", base: number) =>
    lista.length > 0 && (
      <section className="mt-5">
        <div className="entra flex items-baseline justify-between px-5 pb-2" style={orden(base)}>
          <h2 className="flex items-center gap-2 text-[16px] font-semibold tracking-normal">
            <span className={cn("size-2.5 rounded-full", tono === "peligro" ? "bg-peligro" : tono === "alerta" ? "bg-alerta" : "bg-menta-2")} aria-hidden />
            {titulo}
          </h2>
          <span className="cifra text-[13px] text-gris">{plata(total(lista))}</span>
        </div>
        <ul className="flex flex-col gap-2 px-5 md:grid md:grid-cols-2">
          {lista.map((c, n) => (
            <li key={c.id} className="entra" style={orden(base + 1 + n)}>
              <button onClick={() => setAbierto(c)} className="flex w-full items-center gap-3 rounded-[18px] border border-linea bg-white px-3.5 py-3 text-left transition-transform active:scale-[0.99]">
                <Inicial nombre={c.nombre} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15.5px] font-medium">{c.nombre}</span>
                  <span className={cn("block truncate text-[13px]", tono === "peligro" ? "font-medium text-peligro" : "text-gris")}>{cuandoVence(c.vence)}</span>
                  <span className="block truncate text-[12.5px] text-gris">{c.tipo === "deuda" ? "Deuda anterior" : `${textoCuota(c.numero)} · compra del ${fechaCorta(c.venta_fecha)}`}</span>
                </span>
                <span className="text-right">
                  <span className="cifra block text-[15.5px] font-semibold">{plata(saldo(c))}</span>
                  {c.pagado > 0 && <span className="block text-[11.5px] text-gris">pagó una parte</span>}
                </span>
                <ChevronRight className="size-4 shrink-0 text-gris" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      </section>
    );

  return (
    <Pantalla conTabs>
      <Encabezado
        titulo="Cobros" bajada={cobros ? (deuda > 0 ? `Te deben ${plata(deuda)} en total` : "Nadie te debe nada") : undefined} logo
        derecha={
          <button onClick={() => ir("/deuda?volver=/cobros")} className="flex h-10 items-center gap-1.5 rounded-full border border-linea bg-white px-3.5 text-[13px] font-semibold">
            <HandCoins className="size-4 text-alerta" aria-hidden /> Anotar deuda
          </button>
        }
      />

      {cobros && cobros.length > 0 && (
        <div className="entra grid grid-cols-3 gap-2 px-5" style={orden(2)}>
          {[
            { t: "Vencidos", v: total(grupos.vencidos), c: "text-peligro" },
            { t: "Esta semana", v: total(grupos.semana), c: "text-alerta" },
            { t: "Próximos", v: total(grupos.proximos), c: "text-tinta" },
          ].map((x) => (
            <div key={x.t} className="rounded-2xl border border-linea bg-white px-3 py-2.5">
              <p className="text-[12px] text-gris">{x.t}</p>
              <p className={cn("cifra mt-0.5 truncate text-[16px] font-bold", x.c)}>{plata(x.v)}</p>
            </div>
          ))}
        </div>
      )}

      {error && <p className="px-5 py-6 text-[15px] text-peligro">{error}</p>}
      {!cobros && !error && <Cargando />}

      {cobros && cobros.length === 0 && (
        <div className="entra mx-5 mt-4 rounded-3xl border border-linea bg-white px-6 py-10 text-center">
          <PartyPopper className="mx-auto size-8 text-agua" aria-hidden />
          <p className="mt-3 text-[20px] font-bold tracking-tight">Está todo cobrado</p>
          <p className="mt-2 text-[15px] text-gris">Cuando anotes una venta, lo que falta pagar aparece acá para cobrarlo al mes.</p>
          <Boton variante="menta" className="mx-auto mt-5" onClick={() => ir("/")}>Ir a clientas</Boton>
        </div>
      )}

      {seccion("Vencidos", grupos.vencidos, "peligro", 3)}
      {seccion("Esta semana", grupos.semana, "alerta", 4 + grupos.vencidos.length)}
      {seccion("Próximos", grupos.proximos, "gris", 5 + grupos.vencidos.length + grupos.semana.length)}

      <HojaCobro cobro={abierto ? { ...abierto, debeTotal: debePorClienta.get(abierto.clienta_id) } : null} alCerrar={() => setAbierto(null)} alCambiar={cargar} />
      <Tabs />
    </Pantalla>
  );
}
