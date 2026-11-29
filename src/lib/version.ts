// Se fija si hay una versión nueva publicada (comparando el script de index.html).
// Si la app vuelve de estar en segundo plano, recarga sola; si está en uso, avisa.

const actual = () => document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/"]')?.getAttribute("src") || "";

async function hayNueva() {
  try {
    const r = await fetch(`/?v=${Date.now()}`, { cache: "no-store" });
    const html = await r.text();
    const m = html.match(/src="(\/assets\/[^"]+\.js)"/);
    return !!m && !!actual() && m[1] !== actual();
  } catch {
    return false;
  }
}

export function vigilarVersion(alHaberNueva: () => void) {
  let avisada = false;
  const revisar = async (deVuelta: boolean) => {
    if (!(await hayNueva())) return;
    if (deVuelta) return location.reload();
    if (!avisada) { avisada = true; alHaberNueva(); }
  };
  const alVolver = () => document.visibilityState === "visible" && revisar(true);
  document.addEventListener("visibilitychange", alVolver);
  window.addEventListener("pageshow", (e) => e.persisted && revisar(true));
  const t = window.setInterval(() => document.visibilityState === "visible" && revisar(false), 3 * 60 * 1000);
  return () => { document.removeEventListener("visibilitychange", alVolver); clearInterval(t); };
}
