import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Check } from "lucide-react";
import { api } from "@/lib/api";
import type { Clienta, ClientaResumen } from "@/lib/tipos";
import { conPuntos, fechaCorta, hoyIso, leerPlata, linkWhatsApp, ordenar, plata, sinTildes, sumarDias, sumarMes } from "@/lib/util";
import { cn, ir } from "@/lib/navegacion";
import { Boton, Campo, Inicial, MensajeError, Pantalla, Volver, avisar, claseInput, orden } from "@/ui";

type Anotada = { nombre: string; monto: number; vence: string };

// Anotar lo que ya le debían de antes: nombre, cuánto en total y para cuándo. Una atrás de otra.
export function NuevaDeuda({ clientaId: fija, volver }: { clientaId?: number; volver: string }) {
  const [clientas, setClientas] = useState<ClientaResumen[]>([]);
  const [nombre, setNombre] = useState("");
  const [elegida, setElegida] = useState<number | null>(fija ?? null);
  const [mostrarLista, setMostrarLista] = useState(false);
  const [monto, setMonto] = useState("");
  const [telefono, setTelefono] = useState("");
  const [direccion, setDireccion] = useState("");
  const [notas, setNotas] = useState("");
  const [vence, setVence] = useState(() => sumarDias(hoyIso(), 7));
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [anotadas, setAnotadas] = useState<Anotada[]>([]);
  const refNombre = useRef<HTMLInputElement>(null);
  const hoy = hoyIso();

  const cargarClientas = () => api<ClientaResumen[]>("clientas").then((c) => setClientas(ordenar(c))).catch(() => {});
  useEffect(() => {
    if (fija) api<Clienta>(`clientas/${fija}`).then((c) => setNombre(c.nombre)).catch((e) => setError(e.message));
    else cargarClientas();
  }, [fija]);

  const q = sinTildes(nombre.trim().toLowerCase());
  const sugeridas = useMemo(
    () => (q && !elegida ? clientas.filter((c) => sinTildes(c.nombre.toLowerCase()).includes(q)).slice(0, 5) : []),
    [clientas, q, elegida],
  );
  const esNueva = !fija && !elegida && !!q && !clientas.some((c) => sinTildes(c.nombre.toLowerCase()) === q);

  async function guardar(otra: boolean) {
    setError("");
    const n = leerPlata(monto);
    if (!nombre.trim()) { refNombre.current?.focus(); return setError("Poné el nombre de la clienta."); }
    if (!(n > 0)) return setError("Poné cuánto te debe.");
    if (!vence) return setError("Elegí la fecha.");
    setGuardando(true);
    try {
      await api("deudas", { datos: { clienta_id: elegida ?? undefined, nombre: nombre.trim(), monto: Math.round(n), vence, hoy, ...(esNueva ? { telefono, direccion, notas } : {}) } });
      if (fija) { avisar("Deuda anotada"); ir(`/clienta/${fija}`, true); return; }
      if (!otra) { avisar("Deuda anotada"); ir(volver, true); return; }
      setAnotadas((a) => [{ nombre: nombre.trim(), monto: Math.round(n), vence }, ...a]);
      avisar(`Anotada: ${nombre.trim()}`);
      setNombre(""); setElegida(null); setMonto(""); setTelefono(""); setDireccion(""); setNotas("");
      cargarClientas();
      refNombre.current?.focus();
    } catch (err) {
      setError((err as Error).message);
    }
    setGuardando(false);
  }

  const atajo = (t: string, f: string) => (
    <button type="button" onClick={() => setVence(f)} className={cn("h-9 rounded-full border px-3 text-[13px] font-semibold", vence === f ? "border-agua bg-white text-agua" : "border-transparent bg-white/60 text-gris")}>{t}</button>
  );

  return (
    <Pantalla angosta>
      <div className="px-4 pt-[max(env(safe-area-inset-top),8px)]">
        <Volver a={fija ? `/clienta/${fija}` : volver} texto="Volver" />
      </div>
      <h1 className="entra px-5 pt-1 text-[28px] leading-tight">Anotar deuda</h1>
      <p className="entra px-5 pb-4 text-[14px] text-gris" style={orden(1)}>Lo que ya te debían de antes: quién, cuánto en total y para cuándo.</p>

      <form onSubmit={(e: FormEvent) => { e.preventDefault(); guardar(!fija); }} className="flex flex-col gap-4 px-5">
        <section className="entra flex flex-col gap-4 rounded-[20px] bg-menta p-4" style={orden(2)}>
          <div className="relative">
            <Campo etiqueta="Clienta">
              <input
                ref={refNombre} className={claseInput} value={nombre} disabled={!!fija}
                onChange={(e) => { setNombre(e.target.value); setElegida(null); setMostrarLista(true); }}
                onFocus={() => setMostrarLista(true)} onBlur={() => setTimeout(() => setMostrarLista(false), 150)}
                placeholder="Nombre" autoCapitalize="words" autoComplete="off" autoFocus={!fija}
              />
            </Campo>
            {mostrarLista && sugeridas.length > 0 && (
              <ul className="despliega absolute inset-x-0 top-[78px] z-10 overflow-hidden rounded-2xl border border-linea bg-white shadow-[0_12px_28px_rgba(20,34,32,.14)]">
                {sugeridas.map((c) => (
                  <li key={c.id}>
                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { setNombre(c.nombre); setElegida(c.id); setMostrarLista(false); }}
                      className="flex w-full items-center gap-3 border-b border-linea px-3 py-2 text-left last:border-0 active:bg-menta/50">
                      <Inicial nombre={c.nombre} />
                      <span className="flex-1 truncate text-[15px]">{c.nombre}</span>
                      {c.debe > 0.5 && <span className="cifra text-[12px] font-semibold text-alerta">Debe {plata(c.debe)}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {esNueva && (
            <div className="despliega flex flex-col gap-3 rounded-2xl bg-white/70 p-3">
              <p className="text-[13px] font-semibold text-agua">Clienta nueva: cargá sus datos</p>
              <Campo etiqueta="Teléfono" ayuda={telefono && !linkWhatsApp(telefono) ? "Poné el número con característica, ej. 291 445 1203." : undefined}>
                <input className={claseInput} value={telefono} onChange={(e) => setTelefono(e.target.value)} inputMode="tel" autoComplete="off" placeholder="291 445 1203" />
              </Campo>
              <Campo etiqueta="Dirección">
                <input className={claseInput} value={direccion} onChange={(e) => setDireccion(e.target.value)} autoComplete="off" placeholder="Calle 123, barrio" />
              </Campo>
              <Campo etiqueta="Notas">
                <input className={claseInput} value={notas} onChange={(e) => setNotas(e.target.value)} autoComplete="off" placeholder="Lo que quieras acordarte de ella" />
              </Campo>
            </div>
          )}

          <Campo etiqueta="Cuánto te debe en total">
            <input className={`${claseInput} cifra h-14 text-[22px] font-bold`} value={monto} onChange={(e) => setMonto(conPuntos(e.target.value))} inputMode="numeric" placeholder="$ 0" />
          </Campo>

          <div>
            <Campo etiqueta="Para cuándo te tiene que pagar">
              <input type="date" className={claseInput} value={vence} onChange={(e) => setVence(e.target.value)} />
            </Campo>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {atajo("Hoy", hoy)}
              {atajo("7 días", sumarDias(hoy, 7))}
              {atajo("15 días", sumarDias(hoy, 15))}
              {atajo("1 mes", sumarMes(hoy))}
            </div>
          </div>
        </section>

        <MensajeError texto={error} />
        {fija ? (
          <Boton tipo="submit" cargando={guardando}>Guardar deuda</Boton>
        ) : (
          <div className="flex flex-col gap-2">
            <Boton tipo="submit" cargando={guardando}>Guardar y anotar otra</Boton>
            <Boton variante="borde" onClick={() => guardar(false)} disabled={guardando}>Guardar y terminar</Boton>
          </div>
        )}
      </form>

      {anotadas.length > 0 && (
        <section className="mx-5 mt-6">
          <h2 className="pb-2 text-[14px] font-semibold tracking-normal">Anotadas recién</h2>
          <ul className="overflow-hidden rounded-[18px] border border-linea bg-white">
            {anotadas.map((a, n) => (
              <li key={n} className="despliega flex items-center gap-3 border-b border-linea px-4 py-2.5 last:border-0">
                <Check className="size-4 text-agua" aria-hidden />
                <span className="min-w-0 flex-1 truncate text-[15px]">{a.nombre}</span>
                <span className="text-right">
                  <span className="cifra block text-[15px] font-semibold">{plata(a.monto)}</span>
                  <span className="block text-[12px] text-gris">vence {fechaCorta(a.vence)}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Pantalla>
  );
}
