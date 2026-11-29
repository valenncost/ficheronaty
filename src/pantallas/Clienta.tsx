import { useEffect, useState, type FormEvent } from "react";
import { Check, ChevronRight, Clock, HandCoins, MapPin, Pencil, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import type { Clienta, Cuota, Venta } from "@/lib/tipos";
import { destinoLink, cuandoVence, diasEntre, fechaCorta, fechaLarga, hoyIso, linkMaps, linkWhatsApp, mensajeDetalle, mensajeRecordatorio, plata, saldo, textoCuota } from "@/lib/util";
import { cn, ir } from "@/lib/navegacion";
import {
  Boton, BotonFlotante, Campo, Cargando, CargandoFicha, IconoWhatsApp, Inicial, MensajeError, Pantalla, Volver, avisar, claseInput, orden,
} from "@/ui";
import { HojaCobro, type CobroHoja } from "@/pantallas/Cobros";

// Estado de una mitad: pagada, a medias o pendiente
function EstadoCuota({ q, alTocar, etiqueta }: { q: Cuota; alTocar: () => void; etiqueta?: string }) {
  const falta = saldo(q);
  const vencida = falta > 0 && diasEntre(hoyIso(), q.vence) < 0;
  return (
    <button onClick={alTocar} className="flex w-full items-center gap-2.5 rounded-xl px-1 py-2 text-left active:bg-menta/50">
      <span className={cn("grid size-7 shrink-0 place-items-center rounded-full", falta <= 0 ? "bg-menta text-agua" : vencida ? "bg-peligro-f text-peligro" : "bg-alerta-f text-alerta")}>
        {falta <= 0 ? <Check className="size-4" strokeWidth={2.6} aria-hidden /> : <Clock className="size-4" aria-hidden />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-medium">{etiqueta || textoCuota(q.numero)} · <span className="cifra">{plata(q.monto)}</span></span>
        <span className={cn("block text-[12.5px]", vencida ? "font-medium text-peligro" : "text-gris")}>
          {falta <= 0
            ? `Pagado${q.pagos.length ? ` el ${fechaCorta(q.pagos[q.pagos.length - 1].fecha)}` : ""}`
            : `${q.pagado > 0 ? `Falta ${plata(falta)} · ` : ""}${cuandoVence(q.vence)}`}
        </span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-gris" aria-hidden />
    </button>
  );
}

export function FichaClienta({ id }: { id: number }) {
  const [c, setC] = useState<Clienta | null>(null);
  const [error, setError] = useState("");
  const [abierta, setAbierta] = useState<number | null>(null);
  const [cobro, setCobro] = useState<CobroHoja | null>(null);

  const cargar = () => api<Clienta>(`clientas/${id}`).then(setC).catch((e) => setError(e.message));
  useEffect(() => { cargar(); }, [id]);

  async function borrarVenta(v: Venta) {
    if (!confirm(v.tipo === "deuda" ? `¿Borrar la deuda de ${plata(v.total)}?` : `¿Borrar la compra del ${fechaLarga(v.fecha)} (${plata(v.total)})? Se borran también sus cobros.`)) return;
    await api(`ventas/${v.id}`, { metodo: "DELETE" });
    avisar("Compra borrada");
    cargar();
  }

  async function mandarDetalle(v: Venta) {
    if (!c) return;
    const texto = mensajeDetalle(c.nombre, v);
    const wa = c.telefono ? linkWhatsApp(c.telefono, texto) : null;
    if (wa) { if (destinoLink(wa)) window.open(wa, "_blank", "noopener"); else window.location.href = wa; return; }
    try { await navigator.clipboard.writeText(texto); avisar("Detalle copiado: pegalo en WhatsApp"); }
    catch { avisar("Cargale el teléfono para mandarlo"); }
  }

  if (error) return <Pantalla><div className="px-5 pt-4"><Volver a="/" texto="Clientas" /><p className="mt-6 text-peligro">{error}</p></div></Pantalla>;
  if (!c) return <Pantalla><CargandoFicha /></Pantalla>;

  const wa = c.telefono ? linkWhatsApp(c.telefono) : null;
  const debe = c.ventas.reduce((s, v) => s + v.cuotas.reduce((t, q) => t + saldo(q), 0), 0);
  const compro = c.ventas.filter((v) => v.tipo === "venta").reduce((s, v) => s + v.total, 0);
  const compras = c.ventas.filter((v) => v.tipo === "venta").length;
  const borradores = c.ventas.filter((v) => v.tipo === "borrador");
  const ventas = c.ventas.filter((v) => v.tipo !== "borrador");

  async function borrarBorrador(v: Venta) {
    if (!confirm("¿Borrar este borrador? Lo que se estaba probando se borra.")) return;
    await api(`ventas/${v.id}`, { metodo: "DELETE" });
    avisar("Borrador borrado");
    cargar();
  }
  const abrirCobro = (q: Cuota, v: Venta) => setCobro({ ...q, venta_fecha: v.fecha, nombre: c.nombre, telefono: c.telefono, tipo: v.tipo, debeTotal: debe });

  return (
    <Pantalla>
      <div className="flex items-center justify-between px-4 pt-[max(env(safe-area-inset-top),8px)]">
        <Volver a="/" texto="Clientas" />
        <button onClick={() => ir(`/clienta/${c.id}/editar`)} className="flex h-11 items-center gap-1.5 px-2 text-[14px] font-medium text-gris">
          <Pencil className="size-4" aria-hidden /> Editar
        </button>
      </div>

      <div className="md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] md:items-start md:gap-8">
        <div className="md:sticky md:top-4">
          <div className="flex items-center gap-3.5 px-5 pb-4 pt-1">
            <Inicial nombre={c.nombre} grande />
            <div className="min-w-0">
              <h1 className="entra text-[26px] leading-[1.1]" style={orden(1)}>{c.nombre}</h1>
              {c.telefono && <p className="entra mt-0.5 text-[14px] text-gris" style={orden(2)}>{c.telefono}</p>}
            </div>
          </div>

          {(wa || c.direccion) && (
            <div style={orden(3)} className="entra mx-5 mb-3 flex gap-2">
              {wa && (
                <a href={wa} target={destinoLink(wa)} rel="noopener" className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-wa text-[15px] font-semibold text-white transition-transform active:scale-[0.98]">
                  <IconoWhatsApp /> WhatsApp
                </a>
              )}
              {c.direccion && (
                <a href={linkMaps(c.direccion)} target="_blank" rel="noopener" className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl border border-linea bg-white text-[15px] font-semibold transition-transform active:scale-[0.98]">
                  <MapPin className="size-5 text-agua" aria-hidden /> Cómo llegar
                </a>
              )}
            </div>
          )}
          {debe > 0 && c.telefono && linkWhatsApp(c.telefono) && (
            <a href={linkWhatsApp(c.telefono, mensajeRecordatorio(c.nombre, debe))!} target={destinoLink(linkWhatsApp(c.telefono))} rel="noopener" style={orden(3)}
              className="entra mx-5 mb-3 flex h-11 items-center justify-center gap-2 rounded-2xl border border-alerta/30 bg-alerta-f text-[14.5px] font-semibold text-alerta transition-transform active:scale-[0.98]">
              <IconoWhatsApp /> Pasarle el saldo · {plata(debe)}
            </a>
          )}
          {c.telefono && !wa && <p className="mx-5 mb-3 text-[13px] text-gris">El teléfono no parece completo para armar el WhatsApp. Revisalo en Editar.</p>}

          <div className="entra grid grid-cols-2 gap-2.5 px-5" style={orden(4)}>
            <div className={cn("rounded-2xl border px-4 py-3", debe > 0 ? "border-alerta/30 bg-alerta-f" : "border-linea bg-white")}>
              <p className="text-[12px] text-gris">Te debe</p>
              <p className={cn("cifra mt-0.5 text-[19px] font-semibold", debe > 0 && "text-alerta")}>{plata(debe)}</p>
            </div>
            <div className="rounded-2xl border border-linea bg-white px-4 py-3">
              <p className="text-[12px] text-gris">Te compró</p>
              <p className="cifra mt-0.5 text-[19px] font-semibold">{plata(compro)}</p>
            </div>
          </div>

          {c.direccion && <p style={orden(5)} className="entra mx-5 mt-2.5 flex gap-2 text-[14px] text-gris"><MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />{c.direccion}</p>}
          {c.notas && <p style={orden(5)} className="entra mx-5 mt-2.5 whitespace-pre-line rounded-2xl bg-menta px-4 py-3 text-[14px] text-[#2f4a45]">{c.notas}</p>}
        </div>

        <div>
          <div className="entra flex items-baseline justify-between px-5 pb-2 pt-6 md:pt-2" style={orden(5)}>
            <h2 className="text-[16px] font-semibold tracking-normal">Compras{compras > 0 && <span className="ml-1.5 text-[13px] font-normal text-gris">{compras}</span>}</h2>
            <button onClick={() => ir(`/clienta/${c.id}/deuda`)} className="flex h-9 items-center gap-1.5 rounded-full border border-linea bg-white px-3 text-[13px] font-semibold">
              <HandCoins className="size-4 text-alerta" aria-hidden /> Anotar deuda
            </button>
          </div>

          {borradores.length > 0 && (
            <div className="mb-3 flex flex-col gap-2.5 px-5">
              {borradores.map((v) => (
                <div key={v.id} className="entra rounded-[20px] border-2 border-dashed border-menta-2 bg-white p-4">
                  <div className="flex items-start justify-between gap-3">
                    <span>
                      <span className="inline-block rounded-full bg-menta px-2.5 py-0.5 text-[12px] font-semibold text-agua">A prueba</span>
                      <span className="mt-1 block text-[13px] text-gris">Desde el {fechaLarga(v.fecha)}</span>
                    </span>
                    {v.total > 0 && <span className="cifra text-[15px] font-semibold">{plata(v.total)}</span>}
                  </div>
                  <ul className="mt-2.5 flex flex-col gap-1">
                    {v.items.map((i) => (
                      <li key={i.id} className="flex items-baseline gap-2 text-[14.5px]">
                        <span className="min-w-0 flex-1 truncate">{i.cantidad > 1 && <span className="font-semibold">{i.cantidad} × </span>}{i.prenda}</span>
                        <span className={cn("cifra text-[13.5px]", i.precio ? "font-semibold" : "text-gris")}>{i.precio ? plata(i.precio * i.cantidad) : "sin precio"}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-3 flex gap-2">
                    <Boton className="h-11 flex-1 text-[14px]" onClick={() => ir(`/clienta/${c.id}/venta?borrador=${v.id}`)}>Confirmar</Boton>
                    <Boton variante="borde" className="h-11 text-[14px]" onClick={() => ir(`/clienta/${c.id}/venta/${v.id}`)}><Pencil className="size-4" aria-hidden /> Editar</Boton>
                    <button onClick={() => borrarBorrador(v)} aria-label="Borrar borrador" className="grid size-11 place-items-center rounded-2xl border border-linea text-gris">
                      <Trash2 className="size-[18px]" aria-hidden />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {ventas.length === 0 && borradores.length === 0 && (
            <p style={orden(6)} className="entra mx-5 rounded-2xl border border-dashed border-menta-2 px-5 py-8 text-center text-[15px] text-gris">
              Todavía no te compró nada. Tocá "Nueva venta" para anotar la primera.
            </p>
          )}

          <ul className="flex flex-col gap-2.5 px-5">
            {ventas.map((v, n) => {
              const falta = v.cuotas.reduce((t, q) => t + saldo(q), 0);
              const expandida = n === 0 || abierta === v.id || falta > 0;
              const prendas = v.items.reduce((t, i) => t + i.cantidad, 0);
              return (
                <li key={v.id} className="entra rounded-[20px] border border-linea bg-white p-4" style={orden(6 + n)}>
                  <button className="flex w-full items-start justify-between gap-3 text-left" onClick={() => setAbierta(abierta === v.id ? null : v.id)} aria-expanded={expandida}>
                    <span className="min-w-0">
                      <span className="block text-[15px] font-semibold">{v.tipo === "deuda" ? "Deuda anterior" : fechaLarga(v.fecha)}</span>
                      <span className="block truncate text-[13px] text-gris">
                        {v.tipo === "deuda" ? `Anotada el ${fechaLarga(v.fecha)}${v.notas ? ` · ${v.notas}` : ""}` : prendas === 0 ? "Sin detalle de prendas" : prendas === 1 ? "1 prenda" : `${prendas} prendas`}
                        {!expandida && prendas > 0 && ` · ${v.items.map((i) => i.prenda).join(", ")}`}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="cifra block text-[15px] font-semibold">{plata(v.total)}</span>
                      <span className={cn("block text-[12px]", falta > 0 ? "font-medium text-alerta" : "text-agua")}>{falta > 0 ? `Debe ${plata(falta)}` : "Pagada"}</span>
                    </span>
                  </button>
                  {expandida && (
                    <div className={n === 0 ? undefined : "despliega"}>
                      {v.items.length > 0 && (
                        <ul className="mt-3 flex flex-col gap-1.5 border-b border-linea pb-3">
                          {v.items.map((i) => (
                            <li key={i.id} className="flex items-baseline gap-2 text-[14.5px]">
                              <span className="min-w-0 flex-1 truncate">{i.cantidad > 1 && <span className="font-semibold">{i.cantidad} × </span>}{i.prenda}</span>
                              {i.precio > 0 && <span className="cifra font-semibold">{plata(i.precio * i.cantidad)}</span>}
                            </li>
                          ))}
                        </ul>
                      )}
                      <div className="mt-1.5">
                        {v.cuotas.map((q) => <EstadoCuota key={q.id} q={q} etiqueta={v.tipo === "deuda" ? "Deuda" : v.cuotas.length === 1 ? "Pago" : undefined} alTocar={() => abrirCobro(q, v)} />)}
                      </div>
                      {v.notas && v.tipo !== "deuda" && <p className="mt-1.5 whitespace-pre-line text-[14px] text-gris">{v.notas}</p>}
                      <div className="mt-2 flex items-center justify-between gap-2">
                        {v.tipo !== "deuda" ? (
                          <button onClick={() => mandarDetalle(v)} className="flex h-10 items-center gap-1.5 rounded-xl bg-wa/10 px-3 text-[13.5px] font-semibold text-[#168a47]">
                            <IconoWhatsApp /> Mandar detalle
                          </button>
                        ) : <span />}
                        <span className="flex items-center">
                        {v.tipo !== "deuda" && (
                          <button onClick={() => ir(`/clienta/${c.id}/venta/${v.id}`)} className="flex h-10 items-center gap-1.5 rounded-xl px-2 text-[13px] text-gris">
                            <Pencil className="size-4" aria-hidden /> Editar
                          </button>
                        )}
                        <button onClick={() => borrarVenta(v)} className="flex h-10 items-center gap-1.5 rounded-xl px-2 text-[13px] text-gris">
                          <Trash2 className="size-4" aria-hidden /> {v.tipo === "deuda" ? "Borrar deuda" : "Borrar"}
                        </button>
                        </span>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <HojaCobro cobro={cobro} alCerrar={() => setCobro(null)} alCambiar={cargar} />
      <BotonFlotante conTabs={false} onClick={() => ir(`/clienta/${c.id}/venta`)}><span className="text-[20px] leading-none">+</span> Nueva venta</BotonFlotante>
    </Pantalla>
  );
}

export function FormClienta({ id }: { id?: number }) {
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [direccion, setDireccion] = useState("");
  const [talles, setTalles] = useState("");
  const [notas, setNotas] = useState("");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [listo, setListo] = useState(!id);

  useEffect(() => {
    if (!id) return;
    api<Clienta>(`clientas/${id}`).then((c) => {
      setNombre(c.nombre); setTelefono(c.telefono); setDireccion(c.direccion); setTalles(c.talles); setNotas(c.notas); setListo(true);
    }).catch((e) => setError(e.message));
  }, [id]);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setError("");
    setGuardando(true);
    try {
      const datos = { nombre, telefono, direccion, talles, notas };
      if (id) {
        await api(`clientas/${id}`, { metodo: "PUT", datos });
        avisar("Cambios guardados");
        ir(`/clienta/${id}`, true);
      } else {
        const r = await api<{ id: number }>("clientas", { datos });
        avisar("Clienta cargada");
        ir(`/clienta/${r.id}`, true);
      }
    } catch (err) {
      setError((err as Error).message);
      setGuardando(false);
    }
  }

  async function borrar() {
    if (!id || !confirm(`¿Borrar a ${nombre} con todas sus compras y cobros? No se puede deshacer.`)) return;
    await api(`clientas/${id}`, { metodo: "DELETE" });
    avisar("Clienta borrada");
    ir("/", true);
  }

  const wa = telefono ? linkWhatsApp(telefono) : null;

  return (
    <Pantalla angosta>
      <div className="px-4 pt-[max(env(safe-area-inset-top),8px)]">
        <Volver a={id ? `/clienta/${id}` : "/"} texto={id ? "Volver" : "Clientas"} />
      </div>
      <h1 className="entra px-5 pb-5 pt-1 text-[28px] leading-tight">{id ? "Editar clienta" : "Nueva clienta"}</h1>
      {!listo ? <Cargando /> : (
        <form onSubmit={guardar} className="entra flex flex-col gap-4 px-5" style={orden(1)}>
          <Campo etiqueta="Nombre y apellido">
            <input className={claseInput} value={nombre} onChange={(e) => setNombre(e.target.value)} required autoFocus={!id} autoCapitalize="words" placeholder="Claudia Acosta" />
          </Campo>
          <Campo etiqueta="Teléfono" ayuda={telefono ? (wa ? "Listo: se arma el botón de WhatsApp." : "Poné el número con característica, ej. 291 445 1203.") : "Con el teléfono se arma solo el botón de WhatsApp."}>
            <input className={claseInput} value={telefono} onChange={(e) => setTelefono(e.target.value)} inputMode="tel" autoComplete="off" placeholder="291 445 1203" />
          </Campo>
          <Campo etiqueta="Dirección" ayuda="Para abrir el mapa cuando vas a entregarle.">
            <input className={claseInput} value={direccion} onChange={(e) => setDireccion(e.target.value)} autoComplete="off" placeholder="Calle 123, barrio" />
          </Campo>
          <Campo etiqueta="Notas">
            <textarea className={`${claseInput} h-28 resize-none py-3`} value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Lo que le gusta, colores, cuándo le queda bien que pases…" />
          </Campo>
          <MensajeError texto={error} />
          <Boton tipo="submit" cargando={guardando} className="mt-1">{id ? "Guardar cambios" : "Cargar clienta"}</Boton>
          {id && <Boton variante="peligro" onClick={borrar}><Trash2 className="size-4" aria-hidden /> Borrar clienta</Boton>}
        </form>
      )}
    </Pantalla>
  );
}
