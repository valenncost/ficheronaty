import { useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { Boton, Campo, Logo, MensajeError, claseInput, orden } from "@/ui";

// Entrar con contraseña, o crearla la primera vez con el código de configuración
export function Acceso({ configurada, alEntrar }: { configurada: boolean; alEntrar: () => void }) {
  const [codigo, setCodigo] = useState("");
  const [password, setPassword] = useState("");
  const [repetir, setRepetir] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!configurada && password !== repetir) return setError("Las dos contraseñas no coinciden.");
    setEnviando(true);
    try {
      if (configurada) await api("entrar", { datos: { password } });
      else await api("configurar", { datos: { codigo, password } });
      alEntrar();
    } catch (err) {
      setError((err as Error).message);
      setEnviando(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-svh max-w-sm flex-col justify-center px-6 py-10">
      <Logo grande />
      <h1 style={orden(2)} className="entra mt-6 text-center text-[30px] leading-tight">{configurada ? "Hola, Naty" : "Creá tu contraseña"}</h1>
      <p className="mt-3 text-center text-[15px] text-gris">
        {configurada ? "Entrá a tu fichero de clientas y ventas." : "Es la primera vez. Poné el código que te pasaron y elegí tu contraseña."}
      </p>
      <form onSubmit={enviar} style={orden(4)} className="entra mt-8 flex flex-col gap-4">
        {!configurada && (
          <Campo etiqueta="Código">
            <input className={`${claseInput} uppercase tracking-wider`} value={codigo} onChange={(e) => setCodigo(e.target.value)}
              autoCapitalize="characters" autoComplete="off" placeholder="NATY-XXXX-XXXX" required />
          </Campo>
        )}
        <Campo etiqueta={configurada ? "Contraseña" : "Contraseña nueva"} ayuda={!configurada ? "Al menos 6 caracteres." : undefined}>
          <input className={claseInput} type="password" value={password} onChange={(e) => setPassword(e.target.value)}
            autoComplete={configurada ? "current-password" : "new-password"} required minLength={configurada ? 1 : 6} autoFocus={configurada} />
        </Campo>
        {!configurada && (
          <Campo etiqueta="Repetí la contraseña">
            <input className={claseInput} type="password" value={repetir} onChange={(e) => setRepetir(e.target.value)} autoComplete="new-password" required />
          </Campo>
        )}
        <MensajeError texto={error} />
        <Boton tipo="submit" cargando={enviando} className="mt-2">{configurada ? "Entrar" : "Crear y entrar"}</Boton>
      </form>
    </main>
  );
}
