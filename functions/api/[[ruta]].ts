// API del Fichero Naty (Cloudflare Pages Functions + D1)
// Un solo usuario: la dueña. Login con contraseña y cookie firmada.
// Cada venta se cobra en dos mitades: la primera al entregar y la segunda al mes.

interface Env {
  DB: D1Database;
}

type Ctx = EventContext<Env, string, unknown>;

const DIAS_SESION = 90;
const ITERACIONES = 10000; // PBKDF2 (bajo por el límite de CPU del plan gratis; hay bloqueo por intentos)
const MAX_FALLOS = 5;
const MINUTOS_BLOQUEO = 15;
// Código de un solo uso para crear la contraseña la primera vez (acá queda solo su hash)
const CODIGO_HASH = "18dc069bf349e8a5472b6f7aa0717813954fa6a84e2bbe853ca81d28653137b1";

// ---------- utilidades ----------

const json = (datos: unknown, estado = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(datos), {
    status: estado,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra },
  });

const error = (mensaje: string, estado = 400) => json({ error: mensaje }, estado);

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const deHex = (s: string) => new Uint8Array(s.match(/.{2}/g)!.map((h) => parseInt(h, 16)));

async function sha256(texto: string) {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto)));
}

async function hashPassword(password: string, salHex?: string) {
  const sal = salHex ? deHex(salHex) : crypto.getRandomValues(new Uint8Array(16));
  const clave = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: sal, iterations: ITERACIONES }, clave, 256);
  return { sal: hex(sal.buffer as ArrayBuffer), hash: hex(bits) };
}

function igualSeguro(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function leerConfig(db: D1Database) {
  const { results } = await db.prepare("SELECT clave, valor FROM config").all<{ clave: string; valor: string }>();
  return Object.fromEntries(results.map((r) => [r.clave, r.valor])) as Record<string, string>;
}

const ponerConfig = (db: D1Database, clave: string, valor: string) =>
  db.prepare("INSERT INTO config (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor").bind(clave, valor);

async function secretoSesion(db: D1Database, cfg: Record<string, string>) {
  if (cfg.secreto_sesion) return cfg.secreto_sesion;
  const s = hex(crypto.getRandomValues(new Uint8Array(32)).buffer as ArrayBuffer);
  await ponerConfig(db, "secreto_sesion", s).run();
  return s;
}

async function firmar(secreto: string, dato: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secreto), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(dato)));
}

async function cookieSesion(secreto: string) {
  const vence = Date.now() + DIAS_SESION * 864e5;
  const valor = `${vence}.${await firmar(secreto, String(vence))}`;
  return `sesion=${valor}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${DIAS_SESION * 86400}`;
}

async function sesionValida(req: Request, secreto: string | undefined) {
  if (!secreto) return false;
  const m = (req.headers.get("cookie") || "").match(/(?:^|;\s*)sesion=([^;]+)/);
  if (!m) return false;
  const [vence, firma] = m[1].split(".");
  if (!vence || !firma || Number(vence) < Date.now()) return false;
  return igualSeguro(firma, await firmar(secreto, vence));
}

const texto = (v: unknown, max = 500) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const numero = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && isFinite(Number(v)) ? Number(v) : NaN);
const esFecha = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
const esMes = (s: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
const plataValida = (n: number) => isFinite(n) && n >= 0 && n < 1e10;
const FORMAS = ["efectivo", "transferencia"];
const forma = (v: unknown) => (FORMAS.includes(v as string) ? (v as string) : "");

// Mismo día del mes siguiente; si no existe (31/01), el último día de ese mes.
function sumarMes(iso: string) {
  const [a, m, d] = iso.split("-").map(Number);
  const anio = m === 12 ? a + 1 : a;
  const mes = m === 12 ? 1 : m + 1;
  const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  return `${anio}-${String(mes).padStart(2, "0")}-${String(Math.min(d, ultimo)).padStart(2, "0")}`;
}

function mesesAtras(mes: string, n: number) {
  const [a, m] = mes.split("-").map(Number);
  const total = a * 12 + (m - 1) - n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

// ---------- esquema (se crea solo la primera vez) ----------

let esquemaListo = false;
async function asegurarEsquema(db: D1Database) {
  if (esquemaListo) return;
  await db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS config (clave TEXT PRIMARY KEY, valor TEXT NOT NULL)"),
    db.prepare(`CREATE TABLE IF NOT EXISTS clientas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      telefono TEXT NOT NULL DEFAULT '',
      direccion TEXT NOT NULL DEFAULT '',
      talles TEXT NOT NULL DEFAULT '',
      notas TEXT NOT NULL DEFAULT '',
      creada TEXT NOT NULL DEFAULT (datetime('now')))`),
    db.prepare(`CREATE TABLE IF NOT EXISTS ventas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      clienta_id INTEGER NOT NULL REFERENCES clientas(id) ON DELETE CASCADE,
      fecha TEXT NOT NULL,
      total REAL NOT NULL DEFAULT 0,
      costo REAL NOT NULL DEFAULT 0,
      notas TEXT NOT NULL DEFAULT '',
      creada TEXT NOT NULL DEFAULT (datetime('now')))`),
    db.prepare("CREATE INDEX IF NOT EXISTS ventas_clienta ON ventas (clienta_id, fecha)"),
    db.prepare("CREATE INDEX IF NOT EXISTS ventas_fecha ON ventas (fecha)"),
    db.prepare(`CREATE TABLE IF NOT EXISTS venta_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      venta_id INTEGER NOT NULL REFERENCES ventas(id) ON DELETE CASCADE,
      prenda TEXT NOT NULL,
      talle TEXT NOT NULL DEFAULT '',
      cantidad INTEGER NOT NULL DEFAULT 1 CHECK (cantidad > 0),
      costo REAL NOT NULL DEFAULT 0,
      precio REAL NOT NULL DEFAULT 0)`),
    db.prepare("CREATE INDEX IF NOT EXISTS items_venta ON venta_items (venta_id)"),
    db.prepare(`CREATE TABLE IF NOT EXISTS cuotas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      venta_id INTEGER NOT NULL REFERENCES ventas(id) ON DELETE CASCADE,
      numero INTEGER NOT NULL,
      monto REAL NOT NULL,
      vence TEXT NOT NULL)`),
    db.prepare("CREATE INDEX IF NOT EXISTS cuotas_venta ON cuotas (venta_id)"),
    db.prepare("CREATE INDEX IF NOT EXISTS cuotas_vence ON cuotas (vence)"),
    db.prepare(`CREATE TABLE IF NOT EXISTS pagos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cuota_id INTEGER NOT NULL REFERENCES cuotas(id) ON DELETE CASCADE,
      fecha TEXT NOT NULL,
      monto REAL NOT NULL CHECK (monto > 0),
      forma TEXT NOT NULL DEFAULT '')`),
    db.prepare("CREATE INDEX IF NOT EXISTS pagos_cuota ON pagos (cuota_id)"),
    db.prepare("CREATE INDEX IF NOT EXISTS pagos_fecha ON pagos (fecha)"),
    db.prepare(`CREATE TABLE IF NOT EXISTS compras (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fecha TEXT NOT NULL,
      monto REAL NOT NULL CHECK (monto > 0),
      detalle TEXT NOT NULL DEFAULT '',
      creada TEXT NOT NULL DEFAULT (datetime('now')))`),
    db.prepare("CREATE INDEX IF NOT EXISTS compras_fecha ON compras (fecha)"),
    db.prepare(`INSERT INTO config (clave, valor) SELECT 'codigo_hash', ?
      WHERE NOT EXISTS (SELECT 1 FROM config WHERE clave IN ('password_hash', 'codigo_hash'))`).bind(CODIGO_HASH),
  ]);
  // Columnas que se sumaron después: se agregan solas
  const { results: cols } = await db.prepare("PRAGMA table_info(ventas)").all<{ name: string }>();
  if (!cols.some((c) => c.name === "tipo")) await db.prepare("ALTER TABLE ventas ADD COLUMN tipo TEXT NOT NULL DEFAULT 'venta'").run();
  esquemaListo = true;
}

// Lo pagado de cada cuota y lo que falta
const PAGADO = "(SELECT COALESCE(SUM(p.monto), 0) FROM pagos p WHERE p.cuota_id = q.id)";
const SALDO = `(q.monto - ${PAGADO})`;

// ---------- rutas ----------

export const onRequest = async (ctx: Ctx) => {
  try {
    return await manejar(ctx);
  } catch (e) {
    console.error(e);
    return error("Algo falló. Probá de nuevo.", 500);
  }
};

async function manejar({ request, env, params }: Ctx): Promise<Response> {
  const db = env.DB;
  const metodo = request.method;
  const partes = (Array.isArray(params.ruta) ? params.ruta : [params.ruta]).filter(Boolean) as string[];
  const ruta = partes.join("/");
  const url = new URL(request.url);
  const cuerpo = async () => {
    try { return (await request.json()) as Record<string, unknown>; } catch { return {}; }
  };

  await asegurarEsquema(db);
  const cfg = await leerConfig(db);
  const configurada = !!cfg.password_hash;

  // --- acceso ---
  if (ruta === "estado" && metodo === "GET") {
    return json({ configurada, logueada: configurada && (await sesionValida(request, cfg.secreto_sesion)) });
  }

  if (ruta === "configurar" && metodo === "POST") {
    if (configurada) return error("La contraseña ya está creada.", 409);
    const bloqueo = Number(cfg.bloqueo_hasta || 0);
    if (bloqueo > Date.now()) return error("Demasiados intentos. Probá de nuevo en un rato.", 429);
    const b = await cuerpo();
    const codigo = texto(b.codigo, 40).toUpperCase();
    const password = typeof b.password === "string" ? b.password : "";
    if (!cfg.codigo_hash || !igualSeguro(await sha256(codigo), cfg.codigo_hash)) {
      const fallos = Number(cfg.fallos || 0) + 1;
      const ops = [ponerConfig(db, "fallos", String(fallos >= MAX_FALLOS ? 0 : fallos))];
      if (fallos >= MAX_FALLOS) ops.push(ponerConfig(db, "bloqueo_hasta", String(Date.now() + MINUTOS_BLOQUEO * 60000)));
      await db.batch(ops);
      return error("El código no es correcto.", 403);
    }
    if (password.length < 6) return error("La contraseña tiene que tener al menos 6 caracteres.");
    const { sal, hash } = await hashPassword(password);
    const secreto = await secretoSesion(db, cfg);
    await db.batch([
      ponerConfig(db, "password_hash", hash),
      ponerConfig(db, "password_sal", sal),
      ponerConfig(db, "fallos", "0"),
      db.prepare("DELETE FROM config WHERE clave = 'codigo_hash'"),
    ]);
    return json({ ok: true }, 200, { "set-cookie": await cookieSesion(secreto) });
  }

  if (ruta === "entrar" && metodo === "POST") {
    if (!configurada) return error("Primero hay que crear la contraseña.", 409);
    const bloqueo = Number(cfg.bloqueo_hasta || 0);
    if (bloqueo > Date.now()) {
      const min = Math.ceil((bloqueo - Date.now()) / 60000);
      return error(`Demasiados intentos. Probá de nuevo en ${min} min.`, 429);
    }
    const b = await cuerpo();
    const password = typeof b.password === "string" ? b.password : "";
    const { hash } = await hashPassword(password, cfg.password_sal);
    if (!igualSeguro(hash, cfg.password_hash)) {
      const fallos = Number(cfg.fallos || 0) + 1;
      const ops = [ponerConfig(db, "fallos", String(fallos >= MAX_FALLOS ? 0 : fallos))];
      if (fallos >= MAX_FALLOS) ops.push(ponerConfig(db, "bloqueo_hasta", String(Date.now() + MINUTOS_BLOQUEO * 60000)));
      await db.batch(ops);
      return error("Contraseña incorrecta.", 401);
    }
    await db.batch([ponerConfig(db, "fallos", "0"), ponerConfig(db, "bloqueo_hasta", "0")]);
    const secreto = await secretoSesion(db, cfg);
    return json({ ok: true }, 200, { "set-cookie": await cookieSesion(secreto) });
  }

  if (ruta === "salir" && metodo === "POST") {
    return json({ ok: true }, 200, { "set-cookie": "sesion=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0" });
  }

  // --- de acá en adelante, solo con sesión ---
  if (!(await sesionValida(request, cfg.secreto_sesion))) return error("Tenés que entrar de nuevo.", 401);

  // ===== Clientas =====
  if (ruta === "clientas" && metodo === "GET") {
    const { results } = await db.prepare(`
      SELECT c.id, c.nombre, c.telefono,
        (SELECT COUNT(*) FROM ventas v WHERE v.clienta_id = c.id AND v.tipo = 'venta') AS compras,
        (SELECT MAX(fecha) FROM ventas v WHERE v.clienta_id = c.id AND v.tipo = 'venta') AS ultima,
        (SELECT COUNT(*) FROM ventas v WHERE v.clienta_id = c.id AND v.tipo = 'borrador') AS a_prueba,
        (SELECT COALESCE(SUM(${SALDO}), 0) FROM cuotas q JOIN ventas v ON v.id = q.venta_id WHERE v.clienta_id = c.id) AS debe
      FROM clientas c`).all();
    return json(results);
  }

  const leerClienta = (b: Record<string, unknown>) => ({
    nombre: texto(b.nombre, 120), telefono: texto(b.telefono, 40), direccion: texto(b.direccion, 200),
    talles: texto(b.talles, 200), notas: texto(b.notas, 2000),
  });

  if (ruta === "clientas" && metodo === "POST") {
    const c = leerClienta(await cuerpo());
    if (!c.nombre) return error("Falta el nombre.");
    const r = await db.prepare("INSERT INTO clientas (nombre, telefono, direccion, talles, notas) VALUES (?, ?, ?, ?, ?) RETURNING id")
      .bind(c.nombre, c.telefono, c.direccion, c.talles, c.notas).first<{ id: number }>();
    return json({ id: r!.id }, 201);
  }

  let m = ruta.match(/^clientas\/(\d+)$/);
  if (m) {
    const id = Number(m[1]);
    if (metodo === "GET") {
      const clienta = await db.prepare("SELECT id, nombre, telefono, direccion, talles, notas FROM clientas WHERE id = ?").bind(id).first();
      if (!clienta) return error("No existe esa clienta.", 404);
      const [ventas, items, cuotas, pagos] = await db.batch([
        db.prepare("SELECT id, fecha, total, costo, notas, tipo FROM ventas WHERE clienta_id = ? ORDER BY fecha DESC, id DESC").bind(id),
        db.prepare("SELECT i.id, i.venta_id, i.prenda, i.talle, i.cantidad, i.costo, i.precio FROM venta_items i JOIN ventas v ON v.id = i.venta_id WHERE v.clienta_id = ? ORDER BY i.id").bind(id),
        db.prepare(`SELECT q.id, q.venta_id, q.numero, q.monto, q.vence, ${PAGADO} AS pagado FROM cuotas q JOIN ventas v ON v.id = q.venta_id WHERE v.clienta_id = ? ORDER BY q.numero`).bind(id),
        db.prepare("SELECT p.id, p.cuota_id, p.fecha, p.monto, p.forma FROM pagos p JOIN cuotas q ON q.id = p.cuota_id JOIN ventas v ON v.id = q.venta_id WHERE v.clienta_id = ? ORDER BY p.fecha, p.id").bind(id),
      ]);
      const ps = pagos.results as { cuota_id: number }[];
      const qs = (cuotas.results as { id: number; venta_id: number }[]).map((q) => ({ ...q, pagos: ps.filter((p) => p.cuota_id === q.id) }));
      const is = items.results as { venta_id: number }[];
      return json({
        ...clienta,
        ventas: (ventas.results as { id: number }[]).map((v) => ({
          ...v, items: is.filter((i) => i.venta_id === v.id), cuotas: qs.filter((q) => q.venta_id === v.id),
        })),
      });
    }
    if (metodo === "PUT") {
      const c = leerClienta(await cuerpo());
      if (!c.nombre) return error("Falta el nombre.");
      await db.prepare("UPDATE clientas SET nombre = ?, telefono = ?, direccion = ?, talles = ?, notas = ? WHERE id = ?")
        .bind(c.nombre, c.telefono, c.direccion, c.talles, c.notas, id).run();
      return json({ ok: true });
    }
    if (metodo === "DELETE") {
      const deVentas = "SELECT id FROM ventas WHERE clienta_id = ?";
      await db.batch([
        db.prepare(`DELETE FROM pagos WHERE cuota_id IN (SELECT id FROM cuotas WHERE venta_id IN (${deVentas}))`).bind(id),
        db.prepare(`DELETE FROM cuotas WHERE venta_id IN (${deVentas})`).bind(id),
        db.prepare(`DELETE FROM venta_items WHERE venta_id IN (${deVentas})`).bind(id),
        db.prepare("DELETE FROM ventas WHERE clienta_id = ?").bind(id),
        db.prepare("DELETE FROM clientas WHERE id = ?").bind(id),
      ]);
      return json({ ok: true });
    }
  }

  // ===== Ventas =====
  if (ruta === "ventas" && metodo === "POST") {
    const b = await cuerpo();
    const clientaId = numero(b.clienta_id);
    const fecha = texto(b.fecha, 10);
    if (!Number.isInteger(clientaId)) return error("Falta la clienta.");
    if (!esFecha(fecha)) return error("La fecha no es válida.");
    const existe = await db.prepare("SELECT id FROM clientas WHERE id = ?").bind(clientaId).first();
    if (!existe) return error("No existe esa clienta.", 404);

    // Borrador "a prueba": prendas con precio opcional, sin pagos; no cuenta como venta ni deuda
    if (b.borrador) {
      const prendas = (Array.isArray(b.items) ? b.items : []).map((i: any) => ({
        prenda: texto(i?.prenda, 120), cantidad: Math.min(999, Math.max(1, Math.floor(numero(i?.cantidad) || 1))), precio: Math.max(0, Math.round(numero(i?.precio) || 0)),
      })).filter((i) => i.prenda);
      if (!prendas.length) return error("Cargá al menos una prenda.");
      const totalB = prendas.reduce((t, i) => t + i.cantidad * i.precio, 0);
      const vb = await db.prepare("INSERT INTO ventas (clienta_id, fecha, total, costo, notas, tipo) VALUES (?, ?, ?, 0, ?, 'borrador') RETURNING id")
        .bind(clientaId, fecha, totalB, texto(b.notas, 2000)).first<{ id: number }>();
      await db.batch(prendas.map((i) => db.prepare("INSERT INTO venta_items (venta_id, prenda, talle, cantidad, costo, precio) VALUES (?, ?, '', ?, 0, ?)").bind(vb!.id, i.prenda, i.cantidad, i.precio)));
      return json({ id: vb!.id }, 201);
    }

    // Prendas: solo para saber qué se llevó (nombre, talle, cantidad). El precio va en el total.
    const items = (Array.isArray(b.items) ? b.items : []).map((i: any) => ({
      prenda: texto(i?.prenda, 120), talle: texto(i?.talle, 20), cantidad: Math.floor(numero(i?.cantidad) || 1),
      precio: Math.max(0, Math.round(numero(i?.precio) || 0)),
    })).filter((i) => i.prenda);
    for (const i of items) if (!(i.cantidad >= 1 && i.cantidad <= 999)) return error(`Revisá la cantidad de "${i.prenda}".`);
    const sumaPrendas = items.reduce((t, i) => t + i.cantidad * i.precio, 0);
    const total = sumaPrendas > 0 ? sumaPrendas : Math.round(numero(b.total));
    if (!(total > 0 && total < 1e10)) return error("Poné cuánto sale.");

    // Cómo se reparte: lo que paga hoy (1er pago) y lo que queda para dentro de un mes (2º pago)
    const pagaHoy = ["mitad", "todo", "nada", "parcial", "cuotas"].includes(b.paga_hoy as string) ? (b.paga_hoy as string) : "mitad";
    const fp = forma(b.forma);
    let pago1 = Math.ceil(total / 2);
    if (pagaHoy === "todo" || pagaHoy === "nada") pago1 = total;
    if (pagaHoy === "parcial") {
      pago1 = Math.round(numero(b.pagado));
      if (!(pago1 > 0)) return error("Poné cuánto te pagó.");
      if (pago1 >= total) return error("Si te pagó todo, elegí \"Todo\".");
    }
    const pago2 = total - pago1;
    const venceElegido = texto(b.vence, 10);
    const vence2 = esFecha(venceElegido) && venceElegido >= fecha ? venceElegido : sumarMes(fecha);

    const venta = await db.prepare("INSERT INTO ventas (clienta_id, fecha, total, costo, notas) VALUES (?, ?, ?, ?, ?) RETURNING id")
      .bind(clientaId, fecha, total, 0, texto(b.notas, 2000)).first<{ id: number }>();
    const vid = venta!.id;
    const cuota = (n: number) => `(SELECT id FROM cuotas WHERE venta_id = ${vid} AND numero = ${n})`;
    const ops: D1PreparedStatement[] = items.map((i) =>
      db.prepare("INSERT INTO venta_items (venta_id, prenda, talle, cantidad, costo, precio) VALUES (?, ?, ?, ?, 0, ?)")
        .bind(vid, i.prenda, i.talle, i.cantidad, i.precio));
    // Si no paga nada: una sola deuda por el total, para la fecha que eligió
    // "cuotas": no paga hoy, cada cuota con la fecha que eligió
    const v1 = texto(b.vence1, 10), v2 = texto(b.vence2, 10);
    const fechaCuota1 = pagaHoy === "nada" ? vence2 : pagaHoy === "cuotas" && esFecha(v1) ? v1 : fecha;
    const fechaCuota2 = pagaHoy === "cuotas" && esFecha(v2) ? v2 : vence2;
    ops.push(db.prepare("INSERT INTO cuotas (venta_id, numero, monto, vence) VALUES (?, 1, ?, ?)").bind(vid, pago1, fechaCuota1));
    if (pago2 > 0) ops.push(db.prepare("INSERT INTO cuotas (venta_id, numero, monto, vence) VALUES (?, 2, ?, ?)").bind(vid, pago2, fechaCuota2));
    if (pagaHoy !== "nada" && pagaHoy !== "cuotas") ops.push(db.prepare(`INSERT INTO pagos (cuota_id, fecha, monto, forma) VALUES (${cuota(1)}, ?, ?, ?)`).bind(fecha, pago1, fp));
    // Si viene de un borrador, el borrador se reemplaza por esta venta
    const desde = numero(b.desde_borrador);
    if (Number.isInteger(desde)) {
      ops.push(db.prepare("DELETE FROM venta_items WHERE venta_id IN (SELECT id FROM ventas WHERE id = ? AND tipo = 'borrador' AND clienta_id = ?)").bind(desde, clientaId));
      ops.push(db.prepare("DELETE FROM ventas WHERE id = ? AND tipo = 'borrador' AND clienta_id = ?").bind(desde, clientaId));
    }
    try {
      await db.batch(ops);
    } catch (e) {
      await db.prepare("DELETE FROM ventas WHERE id = ?").bind(vid).run();
      throw e;
    }
    return json({ id: vid }, 201);
  }

  // Deuda que ya existía (del cuaderno): no cuenta como venta del mes, solo como algo a cobrar
  if (ruta === "deudas" && metodo === "POST") {
    const b = await cuerpo();
    let clientaId = numero(b.clienta_id);
    const nombre = texto(b.nombre, 120).replace(/\s+/g, " ");
    const monto = Math.round(numero(b.monto));
    const vence = texto(b.vence, 10);
    if (!(monto > 0 && monto < 1e10)) return error("Poné cuánto te debe.");
    if (!esFecha(vence)) return error("Elegí para cuándo te tiene que pagar.");
    if (!Number.isInteger(clientaId)) {
      // Por nombre: si ya existe (sin importar mayúsculas) la usa; si no, la crea
      if (!nombre) return error("Poné el nombre de la clienta.");
      const ya = await db.prepare("SELECT id FROM clientas WHERE lower(trim(nombre)) = lower(?)").bind(nombre).first<{ id: number }>();
      clientaId = ya ? ya.id : (await db.prepare("INSERT INTO clientas (nombre, telefono, direccion, notas) VALUES (?, ?, ?, ?) RETURNING id")
        .bind(nombre, texto(b.telefono, 40), texto(b.direccion, 200), texto(b.notas, 2000)).first<{ id: number }>())!.id;
    } else {
      const existe = await db.prepare("SELECT id FROM clientas WHERE id = ?").bind(clientaId).first();
      if (!existe) return error("No existe esa clienta.", 404);
    }
    const hoy = esFecha(texto(b.hoy, 10)) ? texto(b.hoy, 10) : new Date().toISOString().slice(0, 10);
    const v = await db.prepare("INSERT INTO ventas (clienta_id, fecha, total, costo, notas, tipo) VALUES (?, ?, ?, 0, ?, 'deuda') RETURNING id")
      .bind(clientaId, hoy, monto, texto(b.detalle, 500)).first<{ id: number }>();
    await db.prepare("INSERT INTO cuotas (venta_id, numero, monto, vence) VALUES (?, 1, ?, ?)").bind(v!.id, monto, vence).run();
    return json({ id: v!.id, clienta_id: clientaId }, 201);
  }

  // Editar una venta: fecha, prendas y notas. Recalcula el total y ajusta lo que falta cobrar.
  m = ruta.match(/^ventas\/(\d+)$/);
  if (m && metodo === "PUT") {
    const id = Number(m[1]);
    const v = await db.prepare("SELECT id, fecha, tipo FROM ventas WHERE id = ?").bind(id).first<{ id: number; fecha: string; tipo: string }>();
    if (!v) return error("Esa venta ya no existe.", 404);
    if (v.tipo === "deuda") return error("Las deudas se cambian desde el cobro.");
    const esBorrador = v.tipo === "borrador";
    const b = await cuerpo();
    const fecha = texto(b.fecha, 10);
    if (!esFecha(fecha)) return error("La fecha no es válida.");
    const items = (Array.isArray(b.items) ? b.items : []).map((i: any) => ({
      prenda: texto(i?.prenda, 120), cantidad: Math.floor(numero(i?.cantidad) || 1), precio: Math.max(0, Math.round(numero(i?.precio) || 0)),
    })).filter((i) => i.prenda);
    if (!items.length) return error("Dejá al menos una prenda.");
    for (const i of items) {
      if (!(i.cantidad >= 1 && i.cantidad <= 999)) return error(`Revisá la cantidad de "${i.prenda}".`);
      if (!esBorrador && !(i.precio > 0)) return error(`Falta el precio de "${i.prenda}".`);
    }
    const total = items.reduce((t, i) => t + i.cantidad * i.precio, 0);
    const { results: qs } = await db.prepare(`SELECT q.id, q.numero, q.monto, q.vence, ${PAGADO} AS pagado FROM cuotas q WHERE q.venta_id = ? ORDER BY q.numero`)
      .bind(id).all<{ id: number; numero: number; monto: number; vence: string; pagado: number }>();
    const pagadoTotal = qs.reduce((t, q) => t + q.pagado, 0);
    if (total < pagadoTotal) return error(`Ya te pagó ${pagadoTotal.toLocaleString("es-AR")}: el total no puede ser menos que eso.`);
    // Reparte el total nuevo entre las cuotas sin bajar ninguna por debajo de lo ya pagado
    const nuevos: number[] = [];
    if (qs.length === 1) nuevos.push(total);
    else if (qs.length >= 2) {
      // Si la 1ª ya estaba pagada entera, queda como está y la diferencia va a la 2ª
      const primeraPaga = qs[0].pagado >= qs[0].monto - 0.5;
      let c1 = primeraPaga ? Math.min(Math.round(qs[0].monto), total) : Math.max(Math.ceil(total / 2), Math.round(qs[0].pagado));
      let c2 = total - c1;
      if (c2 < qs[1].pagado) { c2 = Math.round(qs[1].pagado); c1 = total - c2; }
      nuevos.push(c1, c2);
    }
    const ops: D1PreparedStatement[] = [
      db.prepare("UPDATE ventas SET fecha = ?, total = ?, notas = ? WHERE id = ?").bind(fecha, total, texto(b.notas, 2000), id),
      db.prepare("DELETE FROM venta_items WHERE venta_id = ?").bind(id),
      ...items.map((i) => db.prepare("INSERT INTO venta_items (venta_id, prenda, talle, cantidad, costo, precio) VALUES (?, ?, '', ?, 0, ?)").bind(id, i.prenda, i.cantidad, i.precio)),
      ...qs.slice(0, 2).map((q, n) => db.prepare("UPDATE cuotas SET monto = ?, vence = ? WHERE id = ?")
        .bind(nuevos[n], q.numero === 1 && q.vence === v.fecha ? fecha : q.vence, q.id)),
    ];
    await db.batch(ops);
    return json({ ok: true });
  }

  if (m && metodo === "DELETE") {
    const id = Number(m[1]);
    await db.batch([
      db.prepare("DELETE FROM pagos WHERE cuota_id IN (SELECT id FROM cuotas WHERE venta_id = ?)").bind(id),
      db.prepare("DELETE FROM cuotas WHERE venta_id = ?").bind(id),
      db.prepare("DELETE FROM venta_items WHERE venta_id = ?").bind(id),
      db.prepare("DELETE FROM ventas WHERE id = ?").bind(id),
    ]);
    return json({ ok: true });
  }

  // ===== Cobros =====
  if (ruta === "cobros" && metodo === "GET") {
    const { results } = await db.prepare(`
      SELECT q.id, q.venta_id, q.numero, q.monto, q.vence, ${PAGADO} AS pagado,
        v.fecha AS venta_fecha, v.total AS venta_total, v.tipo, c.id AS clienta_id, c.nombre, c.telefono
      FROM cuotas q JOIN ventas v ON v.id = q.venta_id JOIN clientas c ON c.id = v.clienta_id
      WHERE ${SALDO} > 0.5
      ORDER BY q.vence, c.nombre COLLATE NOCASE`).all();
    return json(results);
  }

  m = ruta.match(/^cuotas\/(\d+)(?:\/(pago))?$/);
  if (m) {
    const id = Number(m[1]);
    const q = await db.prepare(`SELECT q.id, q.monto, q.vence, ${PAGADO} AS pagado FROM cuotas q WHERE q.id = ?`).bind(id).first<{ id: number; monto: number; vence: string; pagado: number }>();
    if (!q) return error("Ese cobro ya no existe.", 404);
    const b = await cuerpo();
    const saldo = Math.round(q.monto - q.pagado);

    if (m[2] === "pago" && metodo === "POST") {
      if (saldo <= 0) return error("Ese cobro ya está pagado.");
      const fecha = texto(b.fecha, 10);
      if (!esFecha(fecha)) return error("La fecha no es válida.");
      const pedido = b.monto == null || b.monto === "" ? saldo : Math.round(numero(b.monto));
      if (!(pedido > 0)) return error("Poné cuánto te pagó.");
      if (pedido > saldo) return error(`Falta cobrar ${saldo.toLocaleString("es-AR")}; no puede pagar más que eso.`);
      await db.prepare("INSERT INTO pagos (cuota_id, fecha, monto, forma) VALUES (?, ?, ?, ?)").bind(id, fecha, pedido, forma(b.forma)).run();
      return json({ ok: true });
    }
    if (!m[2] && metodo === "PUT") {
      const vence = texto(b.vence, 10);
      const monto = Math.round(numero(b.monto));
      if (!esFecha(vence)) return error("La fecha no es válida.");
      if (!plataValida(monto)) return error("El monto no es válido.");
      if (monto < q.pagado) return error("No puede ser menos de lo que ya te pagó.");
      await db.prepare("UPDATE cuotas SET vence = ?, monto = ? WHERE id = ?").bind(vence, monto, id).run();
      return json({ ok: true });
    }
  }

  m = ruta.match(/^pagos\/(\d+)$/);
  if (m && metodo === "DELETE") {
    await db.prepare("DELETE FROM pagos WHERE id = ?").bind(Number(m[1])).run();
    return json({ ok: true });
  }

  // ===== Compras de stock =====
  if (ruta === "compras" && metodo === "GET") {
    const mes = url.searchParams.get("mes") || "";
    if (!esMes(mes)) return error("Fecha no válida.");
    const { results } = await db.prepare("SELECT id, fecha, monto, detalle FROM compras WHERE substr(fecha, 1, 7) = ? ORDER BY fecha DESC, id DESC").bind(mes).all();
    return json(results);
  }
  if (ruta === "compras" && metodo === "POST") {
    const b = await cuerpo();
    const fecha = texto(b.fecha, 10);
    const monto = Math.round(numero(b.monto));
    if (!esFecha(fecha)) return error("La fecha no es válida.");
    if (!(monto > 0 && monto < 1e10)) return error("Poné cuánto gastaste.");
    const r = await db.prepare("INSERT INTO compras (fecha, monto, detalle) VALUES (?, ?, ?) RETURNING id")
      .bind(fecha, monto, texto(b.detalle, 200)).first<{ id: number }>();
    return json({ id: r!.id }, 201);
  }
  m = ruta.match(/^compras\/(\d+)$/);
  if (m && metodo === "DELETE") {
    await db.prepare("DELETE FROM compras WHERE id = ?").bind(Number(m[1])).run();
    return json({ ok: true });
  }

  // ===== Estadísticas =====
  if (ruta === "estadisticas" && metodo === "GET") {
    const mes = url.searchParams.get("mes") || "";
    const hoy = url.searchParams.get("hoy") || "";
    if (!esMes(mes) || !esFecha(hoy)) return error("Fecha no válida.");
    const desde = mesesAtras(mes, 11);
    const [resumen, prendas, cobrado, porCobrarMes, serieV, serieC, top, deudoras, masVendido, deuda, primeraVenta, compras, serieG] = await db.batch([
      db.prepare("SELECT COUNT(*) AS ventas, COALESCE(SUM(total), 0) AS vendido, COALESCE(SUM(costo), 0) AS costo, COUNT(DISTINCT clienta_id) AS clientas FROM ventas WHERE tipo = 'venta' AND substr(fecha, 1, 7) = ?").bind(mes),
      db.prepare("SELECT COALESCE(SUM(i.cantidad), 0) AS prendas FROM venta_items i JOIN ventas v ON v.id = i.venta_id WHERE substr(v.fecha, 1, 7) = ?").bind(mes),
      db.prepare("SELECT COALESCE(SUM(monto), 0) AS cobrado FROM pagos WHERE substr(fecha, 1, 7) = ?").bind(mes),
      db.prepare(`SELECT COALESCE(SUM(${SALDO}), 0) AS falta FROM cuotas q WHERE substr(q.vence, 1, 7) = ? AND ${SALDO} > 0.5`).bind(mes),
      db.prepare("SELECT substr(fecha, 1, 7) AS mes, SUM(total) AS vendido, SUM(costo) AS costo FROM ventas WHERE tipo = 'venta' AND substr(fecha, 1, 7) BETWEEN ? AND ? GROUP BY 1").bind(desde, mes),
      db.prepare("SELECT substr(fecha, 1, 7) AS mes, SUM(monto) AS cobrado FROM pagos WHERE substr(fecha, 1, 7) BETWEEN ? AND ? GROUP BY 1").bind(desde, mes),
      db.prepare(`SELECT c.id, c.nombre, SUM(v.total) AS total, COUNT(*) AS compras FROM ventas v JOIN clientas c ON c.id = v.clienta_id
        WHERE v.tipo = 'venta' AND substr(v.fecha, 1, 7) = ? GROUP BY c.id ORDER BY total DESC LIMIT 5`).bind(mes),
      db.prepare(`SELECT c.id, c.nombre, SUM(${SALDO}) AS debe, SUM(CASE WHEN q.vence < ? THEN ${SALDO} ELSE 0 END) AS vencido
        FROM cuotas q JOIN ventas v ON v.id = q.venta_id JOIN clientas c ON c.id = v.clienta_id
        WHERE ${SALDO} > 0.5 GROUP BY c.id ORDER BY debe DESC LIMIT 5`).bind(hoy),
      db.prepare(`SELECT MIN(i.prenda) AS prenda, SUM(i.cantidad) AS cantidad FROM venta_items i JOIN ventas v ON v.id = i.venta_id
        WHERE substr(v.fecha, 1, 7) = ? GROUP BY lower(trim(i.prenda)) ORDER BY cantidad DESC LIMIT 5`).bind(mes),
      db.prepare(`SELECT COALESCE(SUM(${SALDO}), 0) AS total, COALESCE(SUM(CASE WHEN q.vence < ? THEN ${SALDO} ELSE 0 END), 0) AS vencido
        FROM cuotas q WHERE ${SALDO} > 0.5`).bind(hoy),
      db.prepare("SELECT MIN(fecha) AS fecha FROM ventas WHERE tipo = 'venta'"),
      db.prepare("SELECT COALESCE(SUM(monto), 0) AS gastado, COUNT(*) AS cantidad FROM compras WHERE substr(fecha, 1, 7) = ?").bind(mes),
      db.prepare("SELECT substr(fecha, 1, 7) AS mes, SUM(monto) AS gastado FROM compras WHERE substr(fecha, 1, 7) BETWEEN ? AND ? GROUP BY 1").bind(desde, mes),
    ]);
    const r = resumen.results[0] as { ventas: number; vendido: number; costo: number; clientas: number };
    const sv = new Map((serieV.results as { mes: string; vendido: number; costo: number }[]).map((s) => [s.mes, s]));
    const sc = new Map((serieC.results as { mes: string; cobrado: number }[]).map((s) => [s.mes, s.cobrado]));
    const sg = new Map((serieG.results as { mes: string; gastado: number }[]).map((s) => [s.mes, s.gastado]));
    const cm = compras.results[0] as { gastado: number; cantidad: number };
    const serie = Array.from({ length: 12 }, (_, n) => {
      const mm = mesesAtras(mes, 11 - n);
      const v = sv.get(mm);
      return { mes: mm, vendido: v?.vendido || 0, ganancia: v ? v.vendido - v.costo : 0, cobrado: sc.get(mm) || 0, gastado: sg.get(mm) || 0 };
    });
    return json({
      mes,
      ventas: r.ventas, vendido: r.vendido, costo: r.costo, ganancia: r.vendido - r.costo, clientas: r.clientas,
      prendas: (prendas.results[0] as { prendas: number }).prendas,
      cobrado: (cobrado.results[0] as { cobrado: number }).cobrado,
      falta_mes: (porCobrarMes.results[0] as { falta: number }).falta,
      deuda: deuda.results[0],
      serie, top: top.results, deudoras: deudoras.results, mas_vendido: masVendido.results,
      primera_venta: (primeraVenta.results[0] as { fecha: string | null }).fecha,
      gastado: cm.gastado, compras: cm.cantidad,
    });
  }

  // ===== Copia de seguridad =====
  if (ruta === "copia" && metodo === "GET") {
    const [c, v, i, q, p, g] = await db.batch([
      db.prepare("SELECT * FROM clientas"), db.prepare("SELECT * FROM ventas"), db.prepare("SELECT * FROM venta_items"),
      db.prepare("SELECT * FROM cuotas"), db.prepare("SELECT * FROM pagos"), db.prepare("SELECT * FROM compras"),
    ]);
    const hoy = new Date().toISOString().slice(0, 10);
    return json({ fecha: hoy, clientas: c.results, ventas: v.results, prendas: i.results, cobros: q.results, pagos: p.results, compras_stock: g.results }, 200, {
      "content-disposition": `attachment; filename="fichero-naty-${hoy}.json"`,
    });
  }

  return error("No encontrado.", 404);
}
