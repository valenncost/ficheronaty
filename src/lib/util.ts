// ---------- fechas ----------
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const DIAS_CORTOS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

export const aFecha = (iso: string) => {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(a, m - 1, d);
};
export const aIso = (f: Date) =>
  `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, "0")}-${String(f.getDate()).padStart(2, "0")}`;
export const hoyIso = () => aIso(new Date());
export const sumarDias = (iso: string, n: number) => { const f = aFecha(iso); f.setDate(f.getDate() + n); return aIso(f); };
export const diasEntre = (a: string, b: string) => Math.round((aFecha(b).getTime() - aFecha(a).getTime()) / 864e5);

export const fechaCorta = (iso: string) => { const f = aFecha(iso); return `${f.getDate()} ${MESES_CORTOS[f.getMonth()]}`; };
export const fechaLarga = (iso: string) => {
  const f = aFecha(iso);
  const anio = f.getFullYear() !== new Date().getFullYear() ? ` de ${f.getFullYear()}` : "";
  return `${f.getDate()} de ${MESES[f.getMonth()]}${anio}`;
};
export const fechaConDia = (iso: string) => { const f = aFecha(iso); return `${DIAS[f.getDay()][0].toUpperCase()}${DIAS[f.getDay()].slice(1)} ${fechaLarga(iso)}`; };
export const diaCorto = (iso: string) => DIAS_CORTOS[aFecha(iso).getDay()];
export const mesAnio = (iso: string) => { const f = aFecha(iso); return `${MESES[f.getMonth()][0].toUpperCase()}${MESES[f.getMonth()].slice(1)} ${f.getFullYear()}`; };

// ---------- nombres ----------
export const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
export const letraDe = (nombre: string) => {
  const l = nombre.trim().charAt(0).toUpperCase();
  if (l === "Ñ") return "Ñ";
  const base = sinTildes(l);
  return /[A-Z]/.test(base) ? base : "#";
};
export const iniciales = (nombre: string) =>
  nombre.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() || "").join("");
export const ordenar = <T extends { nombre: string }>(lista: T[]) =>
  [...lista].sort((a, b) => a.nombre.localeCompare(b.nombre, "es", { sensitivity: "base" }));

// ---------- WhatsApp (números de Argentina) ----------
export function numeroWhatsApp(tel: string) {
  let d = tel.replace(/\D/g, "");
  if (!d) return null;
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("54")) {
    d = d.slice(2);
    if (d.startsWith("9")) d = d.slice(1);
  }
  if (d.startsWith("0")) d = d.slice(1);
  // Saca el 15 después de la característica (2, 3 o 4 cifras)
  if (d.length === 12) {
    for (const largo of [2, 3, 4]) {
      if (d.slice(largo, largo + 2) === "15") { d = d.slice(0, largo) + d.slice(largo + 2); break; }
    }
  }
  if (d.length !== 10) return null;
  return `549${d}`;
}
// Abre siempre el WhatsApp normal (no el Business): en Android se le indica la app exacta
export const linkWhatsApp = (tel: string, mensaje?: string) => {
  const n = numeroWhatsApp(tel);
  if (!n) return null;
  const texto = mensaje ? encodeURIComponent(mensaje) : "";
  const web = `https://wa.me/${n}${mensaje ? `?text=${texto}` : ""}`;
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  if (/android/i.test(ua))
    return `intent://send/?phone=${n}${mensaje ? `&text=${texto}` : ""}#Intent;scheme=whatsapp;package=com.whatsapp;S.browser_fallback_url=${encodeURIComponent(web)};end`;
  if (/iphone|ipad/i.test(ua)) return `whatsapp://send?phone=${n}${mensaje ? `&text=${texto}` : ""}`;
  return web;
};

// Plata: 25000 → "$ 25.000"
export const plata = (n: number) => `${Math.round(n) < 0 ? "-" : ""}$ ${Math.abs(Math.round(n)).toLocaleString("es-AR")}`;
export const textoForma = (p: string) => (p === "efectivo" ? "Efectivo" : p === "transferencia" ? "Transferencia" : "");
// Para montos chicos en gráficos: 1.250.000 → "1,3 M", 85.000 → "85 mil"
export function plataCorta(n: number) {
  const a = Math.abs(n);
  if (a >= 1e6) return `$ ${(n / 1e6).toLocaleString("es-AR", { maximumFractionDigits: 1 })} M`;
  if (a >= 1e3) return `$ ${Math.round(n / 1e3).toLocaleString("es-AR")} mil`;
  return plata(n);
}
// Lee lo que escribe: "25.000", "25000", "$ 25.000" → 25000
export const leerPlata = (s: string) => {
  const limpio = s.replace(/[^\d,]/g, "").replace(",", ".");
  return limpio ? Number(limpio) : NaN;
};
export const conPuntos = (s: string) => {
  const d = s.replace(/\D/g, "");
  return d ? Number(d).toLocaleString("es-AR") : "";
};

// ---------- meses y cobros ----------
// Mismo día del mes siguiente; si no existe (31/01), el último día de ese mes.
export function sumarMes(iso: string) {
  const [a, m, d] = iso.split("-").map(Number);
  const ultimo = new Date(a, m + 1, 0).getDate();
  return aIso(new Date(a, m, Math.min(d, ultimo)));
}
export const mesDe = (iso: string) => iso.slice(0, 7);
export const mesActual = () => mesDe(hoyIso());
export function moverMes(mes: string, n: number) {
  const [a, m] = mes.split("-").map(Number);
  return aIso(new Date(a, m - 1 + n, 1)).slice(0, 7);
}
export const nombreMes = (mes: string) => { const [a, m] = mes.split("-").map(Number); return `${MESES[m - 1][0].toUpperCase()}${MESES[m - 1].slice(1)} ${a}`; };
export const mesCorto = (mes: string) => MESES_CORTOS[Number(mes.slice(5, 7)) - 1];
export const saldo = (q: { monto: number; pagado: number }) => Math.max(0, Math.round(q.monto - q.pagado));
export const textoCuota = (n: number) => (n === 1 ? "1er pago" : "2º pago");
export function cuandoVence(iso: string) {
  const d = diasEntre(hoyIso(), iso);
  if (d === 0) return "Vence hoy";
  if (d === 1) return "Vence mañana";
  if (d === -1) return "Venció ayer";
  if (d < 0) return `Venció hace ${-d} días`;
  if (d < 7) return `Vence el ${diaCorto(iso)} ${fechaCorta(iso)}`;
  return `Vence el ${fechaCorta(iso)}`;
}
// Como lo escribe Naty: "Hola Vane! Te paso saldito $151.000" (con todo lo que debe)
export function mensajeRecordatorio(nombre: string, totalDebe: number) {
  const primer = nombre.trim().split(/\s+/)[0] || "";
  return `Hola ${primer}! Te paso saldito ${plata(totalDebe).replace("$ ", "$")}`;
}
export const linkMaps = (dir: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(dir)}`;

// Detalle de la venta para mandar por WhatsApp, como lo escribe Naty:
// "1 reme negra 2 de $12.000 … Total 2 cuotas de $73.000"
export function mensajeDetalle(nombre: string, v: { total: number; items: { prenda: string; cantidad: number; precio: number }[]; cuotas: { monto: number; vence: string; pagado: number }[] }) {
  const primer = nombre.trim().split(/\s+/)[0] || "";
  const [c1, c2] = v.cuotas;
  const enDos = !!c1 && !!c2 && Math.abs(c1.monto - c2.monto) <= 1;
  const lineas = v.items.map((i) => {
    const sub = i.precio * i.cantidad;
    if (!sub) return `${i.cantidad} ${i.prenda}`;
    return enDos ? `${i.cantidad} ${i.prenda} 2 de ${plata(sub / 2).replace("$ ", "$")}` : `${i.cantidad} ${i.prenda} ${plata(sub).replace("$ ", "$")}`;
  });
  let total: string;
  const p = (n: number) => plata(n).replace("$ ", "$");
  if (enDos) total = `Total 2 cuotas de ${p(c1.monto)}`;
  else if (c1 && c2) total = `Total ${p(v.total)}: ${p(c1.monto)} ahora y ${p(c2.monto)} el ${fechaLarga(c2.vence)}`;
  else total = `Total ${p(v.total)}`;
  return [`${primer} te paso detalle`, ...lineas, total].join("\n");
}

// Los links de la app (intent:// o whatsapp://) se abren en la misma pestaña; los web, en otra
export const destinoLink = (url: string | null) => (url && url.startsWith("http") ? "_blank" : undefined);
