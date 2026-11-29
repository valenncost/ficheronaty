import { useEffect, useState, type FormEvent } from "react";
import { ChevronDown } from "lucide-react";
import { api } from "@/lib/api";
import type { Clienta } from "@/lib/tipos";
import { conPuntos, hoyIso, leerPlata } from "@/lib/util";
import { cn, ir } from "@/lib/navegacion";
import { Boton, Campo, Inicial, MensajeError, Pantalla, SelectorVence, Volver, avisar, calcularVence, claseInput, orden, type ModoVence } from "@/ui";
import { ElegirClienta } from "@/pantallas/NuevaVenta";

// Deuda que ya existía (por ejemplo, del cuaderno): clienta, cuánto debe y para cuándo
export function NuevaDeuda({ clientaId: inicial, volver }: { clientaId?: number; volver: string }) {
  const [clientaId, setClientaId] = useState<number | null>(inicial ?? null);
  const [nombre, setNombre] = useState("");
  const [eligiendo, setEligiendo] = useState(!inicial);
  const [monto, setMonto] = useState("");
  const [modo, setModo] = useState<ModoVence>("7");
  const [otra, setOtra] = useState("");
  const [detalle, setDetalle] = useState("");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const hoy = hoyIso();

  useEffect(() => {
    if (!inicial) return;
    api<Clienta>(`clientas/${inicial}`).then((c) => setNombre(c.nombre)).catch((e) => setError(e.message));
  }, [inicial]);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setError("");
    const n = leerPlata(monto);
    const vence = calcularVence(hoy, modo, otra);
    if (!clientaId) { setEligiendo(true); return setError("Elegí quién te debe."); }
    if (!(n > 0)) return setError("Poné cuánto te debe.");
    if (!vence) return setError("Elegí para cuándo te tiene que pagar.");
    setGuardando(true);
    try {
      await api("deudas", { datos: { clienta_id: clientaId, monto: Math.round(n), vence, detalle, hoy } });
      avisar("Deuda anotada");
      ir(inicial ? `/clienta/${clientaId}` : volver, true);
    } catch (err) {
      setError((err as Error).message);
      setGuardando(false);
    }
  }

  return (
    <Pantalla angosta>
      <div className="px-4 pt-[max(env(safe-area-inset-top),8px)]">
        <Volver a={inicial ? `/clienta/${inicial}` : volver} texto="Volver" />
      </div>
      <h1 className="entra px-5 pt-1 text-[28px] leading-tight">Anotar deuda</h1>
      <p className="entra px-5 pb-4 text-[14px] text-gris" style={orden(1)}>Lo que ya te debían de antes. Aparece en Cobros, pero no se suma a lo vendido del mes.</p>

      <form onSubmit={guardar} className="flex flex-col gap-4 px-5">
        <div className="entra" style={orden(2)}>
          <span className="mb-1.5 block text-[13px] font-medium text-gris">Quién te debe</span>
          <button type="button" disabled={!!inicial} onClick={() => setEligiendo(true)} className={cn(claseInput, "flex items-center gap-3 text-left", !clientaId && "text-gris/70")}>
            {clientaId && nombre ? <><Inicial nombre={nombre} /><span className="flex-1 truncate font-medium text-tinta">{nombre}</span></> : <span className="flex-1">Elegí la clienta…</span>}
            {!inicial && <ChevronDown className="size-5 text-gris" aria-hidden />}
          </button>
        </div>

        <section className="entra flex flex-col gap-4 rounded-[20px] bg-menta p-4" style={orden(3)}>
          <Campo etiqueta="Cuánto te debe">
            <input className={`${claseInput} cifra h-14 text-[22px] font-bold`} value={monto} onChange={(e) => setMonto(conPuntos(e.target.value))} inputMode="numeric" placeholder="$ 0" />
          </Campo>
          <SelectorVence desde={hoy} modo={modo} otra={otra} titulo="¿Para cuándo te tiene que pagar?" cambiar={(m, o) => { setModo(m); setOtra(o); }} />
        </section>

        <div className="entra" style={orden(4)}>
          <Campo etiqueta="Detalle (opcional)">
            <input className={claseInput} value={detalle} onChange={(e) => setDetalle(e.target.value)} placeholder="Ej. lo que se llevó en octubre" autoComplete="off" />
          </Campo>
        </div>

        <MensajeError texto={error} />
        <Boton tipo="submit" cargando={guardando}>Guardar deuda</Boton>
      </form>

      {!inicial && (
        <ElegirClienta
          abierta={eligiendo} alCerrar={() => setEligiendo(false)} titulo="¿Quién te debe?"
          alElegir={(c) => { setClientaId(c.id); setNombre(c.nombre); setEligiendo(false); setError(""); }}
        />
      )}
    </Pantalla>
  );
}
