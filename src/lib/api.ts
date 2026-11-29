// Llamadas a la API. Si la sesión vence, avisa para volver al login.
export class ErrorApi extends Error {
  estado: number;
  constructor(mensaje: string, estado: number) {
    super(mensaje);
    this.estado = estado;
  }
}

let alVencer: (() => void) | null = null;
export const cuandoVenzaLaSesion = (f: () => void) => { alVencer = f; };

export async function api<T = any>(ruta: string, opciones: { metodo?: string; datos?: unknown } = {}): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api/${ruta}`, {
      method: opciones.metodo || (opciones.datos ? "POST" : "GET"),
      headers: opciones.datos ? { "content-type": "application/json" } : undefined,
      body: opciones.datos ? JSON.stringify(opciones.datos) : undefined,
      credentials: "same-origin",
    });
  } catch {
    throw new ErrorApi("No hay conexión. Revisá internet y probá de nuevo.", 0);
  }
  const cuerpo = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401 && !ruta.startsWith("entrar")) alVencer?.();
    throw new ErrorApi(cuerpo.error || "Algo falló. Probá de nuevo.", r.status);
  }
  return cuerpo as T;
}
