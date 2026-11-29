import { useEffect, useState, type FormEvent } from "react";
import { ChevronLeft, ChevronRight, ShoppingBag, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import type { CompraStock } from "@/lib/tipos";
import { conPuntos, fechaLarga, hoyIso, leerPlata, mesActual, mesDe, moverMes, nombreMes, plata } from "@/lib/util";
import { Boton, Campo, Cargando, Encabezado, MensajeError, Pantalla, Tabs, avisar, claseInput, orden } from "@/ui";

// Compras de stock: lo que gasta en mercadería, para saber cuánto le queda por mes
export function Compras() {
  const [mes, setMes] = useState(() => sessionStorage.getItem("mes-compras") || mesActual());
  const [compras, setCompras] = useState<CompraStock[] | null>(null);
  const [error, setError] = useState("");
  const [monto, setMonto] = useState("");
  const [detalle, setDetalle] = useState("");
  const [fecha, setFecha] = useState(hoyIso());
  const [errorForm, setErrorForm] = useState("");
  const [guardando, setGuardando] = useState(false);

  const cargar = (m = mes) => api<CompraStock[]>(`compras?mes=${m}`).then(setCompras).catch((e) => setError(e.message));
  useEffect(() => {
    sessionStorage.setItem("mes-compras", mes);
    setCompras(null);
    setError("");
    cargar(mes);
  }, [mes]);

  async function anotar(e: FormEvent) {
    e.preventDefault();
    setErrorForm("");
    const n = leerPlata(monto);
    if (!(n > 0)) return setErrorForm("Poné cuánto gastaste.");
    setGuardando(true);
    try {
      await api("compras", { datos: { monto: Math.round(n), detalle, fecha } });
      avisar("Compra anotada");
      setMonto(""); setDetalle("");
      if (mesDe(fecha) !== mes) setMes(mesDe(fecha)); else cargar();
    } catch (err) {
      setErrorForm((err as Error).message);
    }
    setGuardando(false);
  }

  async function borrar(c: CompraStock) {
    if (!confirm(`¿Borrar la compra de ${plata(c.monto)} del ${fechaLarga(c.fecha)}?`)) return;
    await api(`compras/${c.id}`, { metodo: "DELETE" });
    avisar("Compra borrada");
    cargar();
  }

  const total = (compras || []).reduce((s, c) => s + c.monto, 0);

  return (
    <Pantalla conTabs>
      <Encabezado titulo="Compras" bajada="Lo que gastás en mercadería" logo />

      <form onSubmit={anotar} className="entra mx-5 flex flex-col gap-3 rounded-[20px] border border-linea bg-white p-4 md:max-w-xl" style={orden(2)}>
        <h2 className="text-[15px] font-semibold tracking-normal">Anotar compra de stock</h2>
        <div className="grid grid-cols-2 gap-2.5">
          <Campo etiqueta="Cuánto gastaste">
            <input className={`${claseInput} cifra text-[18px] font-semibold`} value={monto} onChange={(e) => setMonto(conPuntos(e.target.value))} inputMode="numeric" placeholder="$ 0" />
          </Campo>
          <Campo etiqueta="Fecha">
            <input type="date" className={claseInput} value={fecha} onChange={(e) => setFecha(e.target.value || hoyIso())} />
          </Campo>
        </div>
        <Campo etiqueta="Detalle (opcional)">
          <input className={claseInput} value={detalle} onChange={(e) => setDetalle(e.target.value)} placeholder="Compra de stock" autoComplete="off" />
        </Campo>
        <MensajeError texto={errorForm} />
        <Boton tipo="submit" cargando={guardando} disabled={!monto}>Anotar compra</Boton>
      </form>

      <div className="entra mx-5 mt-5 flex items-center justify-between rounded-2xl border border-linea bg-white p-1 md:max-w-xl" style={orden(3)}>
        <button onClick={() => setMes(moverMes(mes, -1))} aria-label="Mes anterior" className="grid size-11 place-items-center rounded-xl text-gris">
          <ChevronLeft className="size-5" aria-hidden />
        </button>
        <span className="text-[16px] font-semibold">{nombreMes(mes)}</span>
        <button onClick={() => setMes(moverMes(mes, 1))} disabled={mes === mesActual()} aria-label="Mes siguiente" className="grid size-11 place-items-center rounded-xl text-gris disabled:opacity-30">
          <ChevronRight className="size-5" aria-hidden />
        </button>
      </div>

      {error && <p className="px-5 py-6 text-[15px] text-peligro">{error}</p>}
      {!compras && !error && <Cargando filas={3} />}

      {compras && (
        <div className="px-5 md:max-w-xl">
          <div className="entra flex items-baseline justify-between pb-2 pt-4" style={orden(4)}>
            <h2 className="text-[16px] font-semibold tracking-normal">Gastaste en el mes</h2>
            <span className="cifra text-[20px] font-bold">{plata(total)}</span>
          </div>
          {compras.length === 0 ? (
            <p className="entra rounded-2xl border border-dashed border-menta-2 px-5 py-8 text-center text-[15px] text-gris" style={orden(5)}>
              No anotaste compras en {nombreMes(mes).split(" ")[0].toLowerCase()}.
            </p>
          ) : (
            <ul className="entra overflow-hidden rounded-[20px] border border-linea bg-white" style={orden(5)}>
              {compras.map((c) => (
                <li key={c.id} className="flex items-center gap-3 border-b border-linea px-4 py-3 last:border-0">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-menta text-agua"><ShoppingBag className="size-[18px]" aria-hidden /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium">{c.detalle || "Compra de stock"}</span>
                    <span className="block text-[12.5px] text-gris">{fechaLarga(c.fecha)}</span>
                  </span>
                  <span className="cifra text-[15.5px] font-semibold">{plata(c.monto)}</span>
                  <button onClick={() => borrar(c)} aria-label={`Borrar compra de ${plata(c.monto)}`} className="grid size-10 place-items-center rounded-xl text-gris">
                    <Trash2 className="size-[17px]" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <Tabs />
    </Pantalla>
  );
}
