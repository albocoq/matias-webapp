"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

export interface LoginClientProps {
  mode: "staff" | "admin";
  nextPath: string;
}

const KEYPAD_ROWS = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
] as const;

export function LoginClient({ mode, nextPath }: LoginClientProps) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isAdmin = mode === "admin";
  const endpoint = isAdmin ? "/api/auth/admin" : "/api/auth/staff";
  const heading = isAdmin
    ? "Ingresá el código de administración"
    : "Ingresá el código del local";
  const subtitle = isAdmin
    ? "Acceso exclusivo para editar checklists, recetas y calibración."
    : "Desbloqueá esta tablet para acceder al manual operativo de Silvestre.";

  const appendDigit = (digit: string) => {
    setError(null);
    setPin((prev) => (prev.length < 12 ? prev + digit : prev));
  };

  const handleBackspace = () => {
    setError(null);
    setPin((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    setError(null);
    setPin("");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!pin.trim() || submitting) return;

    setError(null);
    setSubmitting(true);

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
        signal: AbortSignal.timeout(20000),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        authenticated?: boolean;
        error?: string;
      };

      if (!response.ok || !payload.authenticated) {
        if (response.status === 401 || response.status === 429) setPin("");
        setError(payload.error || "No se pudo validar el código. Intentá nuevamente.");
        return;
      }

      window.location.assign(nextPath);
    } catch {
      setError("No se pudo validar el código. Verificá la conexión.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main
      data-route="login"
      data-auth-mode={mode}
      className="min-h-screen flex items-center justify-center p-6"
    >
      <section
        data-slot="login-shell"
        className="w-full max-w-[780px] border border-outline bg-surface-low rounded-lg p-6 md:p-8 grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8 items-center"
      >
        <div className="flex flex-col gap-3">
          <p className="text-label-sm uppercase tracking-[0.16em] text-on-surface-variant">
            Silvestre · {isAdmin ? "Administración" : "Acceso del local"}
          </p>
          <h1 className="font-headline text-headline-lg text-on-surface">
            {heading}
          </h1>
          <p className="text-body-md text-on-surface-variant">{subtitle}</p>

          <form
            id="pin-login-form"
            onSubmit={handleSubmit}
            className="flex flex-col gap-3 mt-2"
          >
            <label htmlFor="access-pin" className="text-label-lg text-on-surface">
              Código PIN
            </label>
            <input
              id="access-pin"
              name="pin"
              type="password"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={pin}
              onChange={(event) => {
                setError(null);
                setPin(event.target.value);
              }}
              placeholder="••••"
              maxLength={12}
              required
              disabled={submitting}
              aria-invalid={error ? "true" : undefined}
              aria-describedby={error ? "pin-error" : undefined}
              className="w-full min-h-[52px] px-4 rounded-md border border-outline bg-surface text-on-surface text-title-lg tracking-[0.35em] text-center focus:outline-2 focus:outline-primary"
            />

            {error ? (
              <p
                id="pin-error"
                role="alert"
                data-slot="login-error"
                className="border border-error/40 bg-error/10 text-error rounded-md px-3 py-2 text-body-md"
              >
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={submitting || !pin.trim()}
              className="w-full min-h-[48px] px-5 rounded-md bg-primary text-on-primary text-label-lg disabled:opacity-50"
            >
              {submitting ? "Verificando..." : "Entrar"}
            </button>

            {isAdmin ? (
              <Link
                href="/"
                className="inline-flex items-center justify-center min-h-[48px] px-4 rounded-md border border-outline text-label-lg text-on-surface"
              >
                Volver al inicio
              </Link>
            ) : null}
          </form>
        </div>

        <div
          data-slot="login-keypad"
          role="group"
          aria-label="Teclado numérico"
          className="grid grid-cols-3 gap-2.5"
        >
          {KEYPAD_ROWS.flat().map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => appendDigit(digit)}
              disabled={submitting}
              className="min-h-[56px] rounded-md border border-outline bg-surface text-on-surface text-headline-md font-mono active:bg-surface-high disabled:opacity-50"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            onClick={handleClear}
            disabled={submitting}
            className="min-h-[56px] rounded-md border border-outline bg-surface-container text-on-surface text-label-lg active:bg-surface-high disabled:opacity-50"
          >
            Limpiar
          </button>
          <button
            type="button"
            onClick={() => appendDigit("0")}
            disabled={submitting}
            className="min-h-[56px] rounded-md border border-outline bg-surface text-on-surface text-headline-md font-mono active:bg-surface-high disabled:opacity-50"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            disabled={submitting}
            aria-label="Borrar último dígito"
            className="min-h-[56px] rounded-md border border-outline bg-surface-container text-on-surface text-label-lg active:bg-surface-high disabled:opacity-50"
          >
            Borrar
          </button>
        </div>
      </section>
    </main>
  );
}
