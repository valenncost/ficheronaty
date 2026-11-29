import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ChevronDown, Minus, Plus, Search, UserPlus, X } from "lucide-react";
import { api } from "@/lib/api";
import type { Clienta, ClientaResumen, Forma } from "@/lib/tipos";
import { conPuntos, fechaLarga, hoyIso, leerPlata, ordenar, plata, sinTildes } from "@/lib/util";
import { cn, ir } from "@/lib/navegacion";
import { Boton, Campo, Cargando, Hoja, Inicial, MensajeError, Pantalla, SelectorVence, Volver, avisar, calcularVence, claseInput, orden, type ModoVence } from "@/ui";
import { SelectorForma } from "@/pantallas/Cobros";

type Fila = { clave: number; prenda: string; precio: string; cantidad: number };
type PagaHoy = "todo" | "mitad" | "parcial" | "nada";

let siguiente = 1;
const filaNueva = (): Fila => ({ clave: siguiente++, prenda: "", precio: "", cantidad: 1 });
const valor = (s: string) => { const n = leerPlata(s); return isNaN(n) ? 0 : n; };

// Elegir clienta desde el inicio: buscar por nombre o crearla ahí mismo
export function ElegirClienta({ abierta, alCerrar, alElegir, titulo = "¿A quién le vendiste?" }: { abierta: boolean; alCerrar: () => void; alElegir: (c: { id: number; nombre: string }) => void; titulo?: string }) {
  const [clientas, setClientas] = useState<ClientaResumen[] | null>(null);
  const [buscar, setBuscar] = useState("");
  const [telefono, setTelefono] = useState("");
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!abierta || clientas) return;
    api<ClientaResumen[]>("clientas").then((c) => setClientas(ordenar(c))).catch((e) => setError(e.message));
  }, [abierta]);

  const q = sinTildes(buscar.trim().toLowerCase());
  const lista = useMemo(() => (clientas || []).filter((c) => !q || sinTildes(c.nombre.toLowerCase()).includes(q)), [clientas, q]);
  const exacta = (clientas || []).some((c) => sinTildes(c.nombre.toLowerCase()) === q);

  async function crear() {
    setError(""); setCreando(true);
    try {
      const nombre = buscar.trim().replace(/\s+/g, " ");
      const r = await api<{ id: number }>("clientas", { datos: { nombre, telefono } });
      avisar("Clienta cargada");
      alElegir({ id: r.id, nombre });
    } catch (e) {
      setError((e as Error).message);
    }
    setCreando(false);
  }

  return (
    <Hoja abierta={abierta} alCerrar={alCerrar} titulo={titulo}>
      <label className="flex h-12 items-center gap-2.5 rounded-2xl border border-linea bg-white px-4 focus-within:border-agua">
        <Search className="size-[18px] text-gris" aria-hidden />
        <span className="sr-only">Buscar clienta</span>
        <input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar o escribir el nombre…" autoFocus autoCapitalize="words"
          className="h-full w-full bg-transparent text-[16px] outline-none focus-visible:outline-none placeholder:text-gris/70" />
      </label>

      {q && !exacta && (
        <div className="despliega mt-3 rounded-[18px] border border-dashed border-menta-2 bg-white p-3">
          <p className="text-[14px] font-semibold">Nueva clienta: {buscar.trim()}</p>
          <div className="mt-2 flex gap-2">
            <input className={`${claseInput} h-11`} value={telefono} onChange={(e) => setTelefono(e.target.value)} inputMode="tel" placeholder="Teléfono (opcional)" />
            <Boton variante="menta" className="h-11 shrink-0" onClick={crear} cargando={creando}><UserPlus className="size-4" aria-hidden /> Crear</Boton>
          </div>
        </div>
      )}

      {error && <p className="mt-3 text-[14px] text-peligro">{error}</p>}
      {!clientas && !error && <Cargando filas={3} />}

      <ul className="mt-2">
        {lista.slice(0, 60).map((c) => (
          <li key={c.id}>
            <button type="button" onClick={() => alElegir(c)} className="flex w-full items-center gap-3 border-b border-linea py-2.5 text-left active:bg-menta/50">
              <Inicial nombre={c.nombre} />
              <span className="min-w-0 flex-1 truncate text-[16px]">{c.nombre}</span>
              {c.debe > 0.5 && <span className="cifra shrink-0 text-[12.5px] font-semibold text-alerta">Debe {plata(c.debe)}</span>}
            </button>
          </li>
        ))}
      </ul>
      {clientas && clientas.length > 0 && lista.length === 0 && !q && <p className="py-6 text-center text-[14px] text-gris">Todavía no hay clientas.</p>}
    </Hoja>
  );
}

export function NuevaVenta({ clientaId: inicial, ventaId, borradorId }: { clientaId?: number; ventaId?: number; borradorId?: number }) {
  const editando = !!ventaId;
  // esBorrador: se está editando un borrador "a prueba" (sin pagos, precios opcionales)
  const [esBorrador, setEsBorrador] = useState(false);
  const [clientaId, setClientaId] = useState<number | null>(inicial ?? null);
  const [eligiendo, setEligiendo] = useState(!inicial);
  const [nombre, setNombre] = useState<string | null>(null);
  const [fecha, setFecha] = useState(hoyIso());
  const [filas, setFilas] = useState<Fila[]>([filaNueva()]);
  const [pagaHoy, setPagaHoy] = useState<PagaHoy>("mitad");
  const [pagado, setPagado] = useState("");
  const [modoVence, setModoVence] = useState<ModoVence>("mes");
  const [otraFecha, setOtraFecha] = useState("");
  // Si no paga nada hoy: todo junto en una fecha, o en 2 cuotas con su fecha cada una
  const [enDos, setEnDos] = useState(true);
  const [modo1, setModo1] = useState<ModoVence>("7");
  const [otra1, setOtra1] = useState("");
  const [modo2, setModo2] = useState<ModoVence>("mes");
  const [otra2, setOtra2] = useState("");
  const [forma, setForma] = useState<Forma>("");
  const [notas, setNotas] = useState("");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const enfocar = useRef<number | null>(null);
  const elegir = (c: { id: number; nombre: string }) => { setClientaId(c.id); setNombre(c.nombre); setEligiendo(false); setError(""); };

  useEffect(() => {
    if (!inicial) return;
    api<Clienta>(`clientas/${inicial}`).then((c) => {
      setNombre(c.nombre);
      const cargarDe = ventaId ?? borradorId;
      if (!cargarDe) return;
      // Editar (o confirmar un borrador): carga lo que ya tiene
      const v = c.ventas.find((x) => x.id === cargarDe);
      if (!v) return setError("No encontré esa venta.");
      if (v.tipo === "borrador") {
        if (ventaId) setEsBorrador(true);
        setFecha(borradorId ? hoyIso() : v.fecha);
        setNotas(v.notas);
        setFilas(v.items.length ? v.items.map((i) => ({ clave: siguiente++, prenda: i.prenda, cantidad: i.cantidad, precio: i.precio ? i.precio.toLocaleString("es-AR") : "" })) : [filaNueva()]);
        return;
      }
      setFecha(v.fecha);
      setNotas(v.notas);
      const sinPrecios = v.items.every((i) => !i.precio);
      setFilas(v.items.length
        // Ventas viejas sin precio por prenda: el total va en la primera para no perderlo
        ? v.items.map((i, n) => ({ clave: siguiente++, prenda: i.prenda, cantidad: sinPrecios && n === 0 ? 1 : i.cantidad,
            precio: i.precio ? i.precio.toLocaleString("es-AR") : sinPrecios && n === 0 ? v.total.toLocaleString("es-AR") : "" }))
        : [{ ...filaNueva(), prenda: "Prenda", precio: v.total.toLocaleString("es-AR") }]);
    }).catch((e) => setError(e.message));
  }, [inicial, ventaId, borradorId]);

  useEffect(() => {
    if (enfocar.current == null) return;
    document.getElementById(`prenda-${enfocar.current}`)?.focus();
    enfocar.current = null;
  }, [filas.length]);

  const cambiar = (clave: number, cambio: Partial<Fila>) => setFilas((f) => f.map((x) => (x.clave === clave ? { ...x, ...cambio } : x)));
  const agregar = () => { const n = filaNueva(); enfocar.current = n.clave; setFilas((f) => [...f, n]); };
  const sacar = (clave: number) => setFilas((f) => (f.length > 1 ? f.filter((x) => x.clave !== clave) : f));

  const total = Math.round(filas.reduce((t, f) => t + f.cantidad * valor(f.precio), 0));
  const pagoParcial = Math.round(valor(pagado));
  const hoyPaga = pagaHoy === "todo" ? total : pagaHoy === "mitad" ? Math.ceil(total / 2) : pagaHoy === "parcial" ? Math.min(pagoParcial, total) : 0;
  const falta = total - hoyPaga;
  const vence = calcularVence(fecha, modoVence, otraFecha);
  const venceC1 = calcularVence(fecha, modo1, otra1);
  const venceC2 = venceC1 ? calcularVence(venceC1, modo2, otra2) : "";
  const dosCuotas = pagaHoy === "nada" && enDos;
  const parcialMal = pagaHoy === "parcial" && (pagoParcial <= 0 || pagoParcial >= total);

  const prendasBorrador = () => filas.filter((f) => f.prenda.trim()).map((f) => ({ prenda: f.prenda.trim(), cantidad: f.cantidad, precio: Math.round(valor(f.precio)) || 0 }));

  // Borrador: guardar lo que se está probando, sin pagos y con precio opcional
  async function guardarBorrador(confirmarDespues = false) {
    setError("");
    if (!clientaId) { setEligiendo(true); return setError("Elegí a quién se lo dejaste."); }
    if (!prendasBorrador().length) return setError("Cargá al menos una prenda.");
    setGuardando(true);
    try {
      let id = ventaId;
      if (esBorrador && ventaId) await api(`ventas/${ventaId}`, { metodo: "PUT", datos: { fecha, notas, items: prendasBorrador() } });
      else id = (await api<{ id: number }>("ventas", { datos: { clienta_id: clientaId, fecha, notas, borrador: true, items: prendasBorrador() } })).id;
      if (confirmarDespues) { ir(`/clienta/${clientaId}/venta?borrador=${id}`, true); return; }
      avisar("Borrador guardado");
      ir(`/clienta/${clientaId}`, true);
    } catch (err) {
      setError((err as Error).message);
      setGuardando(false);
    }
  }

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (esBorrador) return guardarBorrador();
    if (!clientaId) { setEligiendo(true); return setError("Elegí a quién le vendiste."); }
    const sinPrecio = filas.find((f) => f.prenda.trim() && !(valor(f.precio) > 0));
    if (sinPrecio) return setError(`Falta el precio de "${sinPrecio.prenda.trim()}".`);
    if (!(total > 0)) return setError("Poné el precio de lo que se llevó.");
    if (editando) {
      setGuardando(true);
      try {
        await api(`ventas/${ventaId}`, {
          metodo: "PUT",
          datos: { fecha, notas, items: filas.filter((f) => f.prenda.trim() || valor(f.precio) > 0).map((f) => ({ prenda: f.prenda.trim() || "Prenda", cantidad: f.cantidad, precio: Math.round(valor(f.precio)) })) },
        });
        avisar("Venta actualizada");
        ir(`/clienta/${clientaId}`, true);
      } catch (err) {
        setError((err as Error).message);
        setGuardando(false);
      }
      return;
    }
    if (dosCuotas && (!venceC1 || !venceC2)) return setError("Elegí la fecha de cada cuota.");
    if (dosCuotas && venceC2 < venceC1) return setError("La 2ª cuota tiene que ser después de la 1ª.");
    if (!dosCuotas && falta > 0 && !vence) return setError("Elegí para cuándo te paga lo que falta.");
    if (pagaHoy === "parcial" && !(pagoParcial > 0)) return setError("Poné cuánto te pagó.");
    if (pagaHoy === "parcial" && pagoParcial >= total) return setError("Si te pagó todo, elegí \"Todo\".");
    setGuardando(true);
    try {
      await api("ventas", {
        datos: {
          clienta_id: clientaId, fecha, notas, desde_borrador: borradorId, paga_hoy: dosCuotas ? "cuotas" : pagaHoy, forma, total, pagado: pagoParcial, vence, vence1: venceC1, vence2: venceC2,
          items: filas.filter((f) => f.prenda.trim() || valor(f.precio) > 0).map((f) => ({ prenda: f.prenda.trim() || "Prenda", cantidad: f.cantidad, precio: Math.round(valor(f.precio)) })),
        },
      });
      avisar("Venta anotada");
      ir(`/clienta/${clientaId}`, true);
    } catch (err) {
      setError((err as Error).message);
      setGuardando(false);
    }
  }

  if (inicial && !nombre && !error) return <Pantalla angosta><Cargando /></Pantalla>;

  const opcion = (v: PagaHoy, t: string) => (
    <button
      type="button" onClick={() => setPagaHoy(v)} aria-pressed={pagaHoy === v}
      className={cn("h-11 rounded-[13px] text-[13.5px] font-semibold transition-colors", pagaHoy === v ? "bg-white text-tinta shadow-sm" : "text-gris")}
    >{t}</button>
  );

  return (
    <Pantalla angosta>
      <div className="px-4 pt-[max(env(safe-area-inset-top),8px)]">
        <Volver a={inicial ? `/clienta/${inicial}` : "/"} texto={inicial ? nombre || "Volver" : "Clientas"} />
      </div>
      <h1 className="entra px-5 pb-4 pt-1 text-[28px] leading-tight">{esBorrador ? "A prueba" : borradorId ? "Confirmar venta" : editando ? "Editar venta" : "Nueva venta"}</h1>
      {esBorrador && <p className="entra -mt-2 px-5 pb-4 text-[14px] text-gris">Sacá lo que devolvió y sumá lo que se queda. Cuando decida, tocá "Confirmar venta".</p>}
      {borradorId && <p className="entra -mt-2 px-5 pb-4 text-[14px] text-gris">Revisá lo que se queda, poné los precios y cómo te paga.</p>}

      <form onSubmit={guardar} className="flex flex-col gap-4 px-5">
        {!inicial && (
          <div className="entra" style={orden(1)}>
            <span className="mb-1.5 block text-[13px] font-medium text-gris">Clienta</span>
            <button type="button" onClick={() => setEligiendo(true)} className={cn(claseInput, "flex items-center gap-3 text-left", !clientaId && "text-gris/70")}>
              {clientaId && nombre ? <><Inicial nombre={nombre} /><span className="flex-1 truncate font-medium text-tinta">{nombre}</span></> : <span className="flex-1">Elegí la clienta…</span>}
              <ChevronDown className="size-5 text-gris" aria-hidden />
            </button>
          </div>
        )}
        <div className="entra" style={orden(1)}>
          <Campo etiqueta="Fecha de entrega">
            <input type="date" className={claseInput} value={fecha} onChange={(e) => setFecha(e.target.value || hoyIso())} required />
          </Campo>
        </div>

        <section className="entra" style={orden(2)}>
          <h2 className="pb-2 text-[13px] font-medium tracking-normal text-gris">Qué se llevó</h2>
          <ul className="flex flex-col gap-2.5">
            {filas.map((f, n) => (
              <li key={f.clave} className="despliega rounded-[20px] border border-linea bg-white p-3">
                <div className="flex items-center gap-2">
                  <label className="flex-1">
                    <span className="sr-only">Prenda {n + 1}</span>
                    <input
                      id={`prenda-${f.clave}`} className={claseInput} value={f.prenda} onChange={(e) => cambiar(f.clave, { prenda: e.target.value })}
                      placeholder="Ej. jean mom negro" autoCapitalize="sentences" autoComplete="off"
                    />
                  </label>
                  {filas.length > 1 && (
                    <button type="button" onClick={() => sacar(f.clave)} aria-label="Sacar prenda" className="grid size-11 shrink-0 place-items-center rounded-2xl text-gris">
                      <X className="size-5" aria-hidden />
                    </button>
                  )}
                </div>
                <div className="mt-2 grid grid-cols-[1fr_auto] items-end gap-2">
                  <Campo etiqueta={`${f.cantidad > 1 ? "Precio de cada una" : "Precio"}${esBorrador ? " (opcional)" : ""}`}>
                    <input className={`${claseInput} cifra`} value={f.precio} onChange={(e) => cambiar(f.clave, { precio: conPuntos(e.target.value) })} inputMode="numeric" placeholder="$ 0" />
                  </Campo>
                  <div>
                    <span className="mb-1.5 block text-[13px] font-medium text-gris">Cantidad</span>
                    <div className="flex h-12 items-center rounded-2xl border border-linea">
                      <button type="button" onClick={() => cambiar(f.clave, { cantidad: Math.max(1, f.cantidad - 1) })} aria-label="Una menos" className="grid size-11 place-items-center text-gris disabled:opacity-40" disabled={f.cantidad <= 1}>
                        <Minus className="size-4" aria-hidden />
                      </button>
                      <span className="cifra w-7 text-center text-[16px] font-semibold" aria-live="polite">{f.cantidad}</span>
                      <button type="button" onClick={() => cambiar(f.clave, { cantidad: Math.min(99, f.cantidad + 1) })} aria-label="Una más" className="grid size-11 place-items-center text-gris">
                        <Plus className="size-4" aria-hidden />
                      </button>
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <button type="button" onClick={agregar} className="mt-2.5 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-menta-2 text-[15px] font-semibold text-agua">
            <Plus className="size-5" aria-hidden /> Agregar otra prenda
          </button>
        </section>

        <section className="entra rounded-[20px] bg-menta p-4" style={orden(3)}>
          <div className="flex items-baseline justify-between">
            <span className="text-[15px] font-medium">Total</span>
            <span className="cifra text-[28px] font-bold tracking-tight">{plata(total)}</span>
          </div>
          {esBorrador && <p className="mt-2 text-[13px] text-[#2f4a45]">Es un borrador: no cuenta como venta ni como deuda. El precio es opcional.</p>}
          {editando && !esBorrador && <p className="mt-2 text-[13px] text-[#2f4a45]">Lo que falta cobrar se ajusta solo al total nuevo. Los pagos y las fechas se cambian desde cada cobro.</p>}

          {!editando && <>
          <p className="mb-2 mt-4 text-[13px] font-medium text-[#2f4a45]">¿Cuánto te paga hoy?</p>
          <div className="grid grid-cols-4 gap-1 rounded-2xl bg-menta-2/60 p-1" role="group" aria-label="Cuánto te paga hoy">
            {opcion("todo", "Todo")}
            {opcion("mitad", "La mitad")}
            {opcion("parcial", "Parcial")}
            {opcion("nada", "Nada")}
          </div>

          {pagaHoy === "parcial" && (
            <div className="despliega mt-3">
              <Campo etiqueta="Cuánto te pagó">
                <input className={`${claseInput} cifra`} value={pagado} onChange={(e) => setPagado(conPuntos(e.target.value))} inputMode="numeric" placeholder="$ 0" autoFocus />
              </Campo>
            </div>
          )}

          {total > 0 && !parcialMal && (
            <ul className="mt-3 flex flex-col gap-1.5 rounded-2xl bg-white/70 px-3.5 py-3 text-[14px]">
              {pagaHoy !== "nada" && (
                <li className="flex justify-between gap-3">
                  <span>Te paga hoy</span>
                  <span className="cifra font-semibold">{plata(hoyPaga)}</span>
                </li>
              )}
              {dosCuotas ? (
                <>
                  <li className="flex justify-between gap-3 font-medium text-alerta"><span>1ª cuota · {venceC1 ? fechaLarga(venceC1) : "—"}</span><span className="cifra shrink-0 font-semibold">{plata(Math.ceil(total / 2))}</span></li>
                  <li className="flex justify-between gap-3 font-medium text-alerta"><span>2ª cuota · {venceC2 ? fechaLarga(venceC2) : "—"}</span><span className="cifra shrink-0 font-semibold">{plata(total - Math.ceil(total / 2))}</span></li>
                </>
              ) : pagaHoy === "nada" ? (
                <li className="flex justify-between gap-3 font-medium text-alerta">
                  <span>Le falta</span>
                  <span className="cifra shrink-0 font-semibold">{plata(total)}</span>
                </li>
              ) : falta > 0 ? (
                <li className="flex justify-between gap-3 font-medium text-alerta">
                  <span>Falta · vence el {vence ? fechaLarga(vence) : "—"}</span>
                  <span className="cifra font-semibold">{plata(falta)}</span>
                </li>
              ) : (
                <li className="text-agua">Queda pagada</li>
              )}
            </ul>
          )}

          {pagaHoy === "nada" && total > 0 && (
            <div className="mt-4">
              <p className="mb-2 text-[13px] font-medium text-[#2f4a45]">¿Cómo te paga?</p>
              <div className="grid grid-cols-2 gap-1 rounded-2xl bg-menta-2/60 p-1" role="group" aria-label="Cómo te paga">
                {([[true, "En 2 cuotas"], [false, "Todo junto"]] as const).map(([v, t]) => (
                  <button key={t} type="button" onClick={() => setEnDos(v)} aria-pressed={enDos === v}
                    className={cn("h-11 rounded-[13px] text-[13.5px] font-semibold transition-colors", enDos === v ? "bg-white text-tinta shadow-sm" : "text-gris")}>{t}</button>
                ))}
              </div>
            </div>
          )}

          {dosCuotas && total > 0 && (
            <div className="despliega mt-4 flex flex-col gap-4">
              <SelectorVence desde={fecha} modo={modo1} otra={otra1} titulo={`1ª cuota (${plata(Math.ceil(total / 2))}): ¿cuándo?`} cambiar={(m, o) => { setModo1(m); setOtra1(o); }} />
              {venceC1 && (
                <SelectorVence desde={venceC1} modo={modo2} otra={otra2} titulo={`2ª cuota (${plata(total - Math.ceil(total / 2))}): ¿cuándo? (contando desde la 1ª)`} cambiar={(m, o) => { setModo2(m); setOtra2(o); }} />
              )}
            </div>
          )}

          {total > 0 && falta > 0 && !parcialMal && !dosCuotas && (
            <div className="mt-4">
              <SelectorVence desde={fecha} modo={modoVence} otra={otraFecha} titulo={pagaHoy === "nada" ? "¿Para cuándo te paga?" : "¿Para cuándo te paga lo que falta?"} cambiar={(m, o) => { setModoVence(m); setOtraFecha(o); }} />
            </div>
          )}

          {pagaHoy !== "nada" && (
            <div className="mt-3">
              <SelectorForma valor={forma} cambiar={setForma} />
            </div>
          )}
                  </>}
        </section>

        <div className="entra" style={orden(4)}>
          <Campo etiqueta="Notas (opcional)">
            <textarea className={`${claseInput} h-20 resize-none py-3`} value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Algo para acordarte de esta venta…" />
          </Campo>
        </div>

        <MensajeError texto={error} />
        {esBorrador ? (
          <div className="flex flex-col gap-2">
            <Boton onClick={() => guardarBorrador(true)} cargando={guardando}>Confirmar venta</Boton>
            <Boton variante="borde" tipo="submit" disabled={guardando}>Guardar borrador</Boton>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <Boton tipo="submit" cargando={guardando} disabled={total <= 0 || (!editando && parcialMal)}>{editando ? "Guardar cambios" : "Guardar venta"}{total > 0 && ` · ${plata(total)}`}</Boton>
            {!editando && !borradorId && (
              <Boton variante="borde" onClick={() => guardarBorrador()} disabled={guardando}>Guardar como borrador (a prueba)</Boton>
            )}
          </div>
        )}
      </form>
      {!inicial && <ElegirClienta abierta={eligiendo} alCerrar={() => setEligiendo(false)} alElegir={elegir} />}
    </Pantalla>
  );
}
