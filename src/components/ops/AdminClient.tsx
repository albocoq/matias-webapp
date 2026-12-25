"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { LockIcon } from "@/components/stitch/Icons";
import { AppTopBarSlot } from "@/components/stitch/ShellSlots";
import { getOpsRepository } from "@/lib/repositories";
import { refreshOps } from "@/lib/repositories/refresh";
import type { OpsDataSnapshot } from "@/types/ops";
import {
  AdminDirectory,
  sectionTitle,
  type AdminSection,
} from "./admin/AdminDirectory";
import { ChecklistSection } from "./admin/ChecklistSection";
import { RecipeSection } from "./admin/RecipeSection";
import { StaffSection } from "./admin/StaffSection";
import { CalibrationSection } from "./admin/CalibrationSection";
import { HistorySection } from "./admin/HistorySection";
import { ResetSection } from "./admin/ResetSection";
import { secondaryButton, type SaveChange } from "./admin/AdminFields";

export function AdminClient({ section }: { section: AdminSection | null }) {
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [passcode, setPasscode] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<OpsDataSnapshot | null>(null);
  const [inlineMove, setInlineMove] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const readVersion = useRef(0);

  const loadData = useCallback(async () => {
    const version = ++readVersion.current;
    try {
      const data = await getOpsRepository().getSnapshot();
      if (version !== readVersion.current) return;
      setSnapshot(data);
      setSyncError(null);
    } catch (err) {
      if (version !== readVersion.current) return;
      setSyncError(
        err instanceof Error ? err.message : "No se pudieron cargar los datos.",
      );
    }
  }, []);

  const checkAccess = useCallback(async () => {
    try {
      const response = await fetch("/api/auth/admin", {
        cache: "no-store",
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) throw new Error();
      const data = await response.json() as { authenticated?: boolean };
      setAuthenticated(Boolean(data.authenticated));
      setAuthError(null);
      setAuthChecked(true);
    } catch {
      setAuthError("No se pudo verificar la sesión. Comprueba la conexión.");
    }
  }, []);

  useEffect(() => {
    if (authChecked) return;
    return refreshOps(checkAccess);
  }, [authChecked, checkAccess]);

  useEffect(() => {
    if (!authenticated || !section || section === "historial") return;
    if (section === "calibracion") {
      // The editable calibration form retains its draft until saved or reopened.
      void loadData();
      return;
    }
    const stop = refreshOps(async () => {
      if (!pending.current) await loadData();
    });
    return () => {
      stop();
      readVersion.current++;
    };
  }, [authenticated, section, loadData]);

  const handleUnlock = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!passcode.trim()) return;
    setAuthError(null);
    try {
      const res = await fetch("/api/auth/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: passcode }),
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setAuthError(body.error || "No se pudo verificar el código.");
        return;
      }
      setPasscode("");
      setAuthenticated(true);
    } catch {
      setAuthError("No se pudo verificar el código. Comprueba la conexión.");
    }
  };

  const handleLock = async () => {
    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: "admin" }),
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) throw new Error();
      setAuthenticated(false);
      setSnapshot(null);
      setFeedback(null);
      window.location.assign("/");
    } catch {
      setError("No se pudo bloquear la administración. Comprueba la conexión e inténtalo de nuevo.");
    }
  };

  const appendDigit = (digit: string) => {
    setAuthError(null);
    setPasscode((prev) => (prev.length < 12 ? prev + digit : prev));
  };

  if (!authChecked) {
    return (
      <div
        data-route="admin"
        className="min-h-screen flex flex-col silvestre-canvas"
      >
        <AppTopBarSlot title="Administración" backHref="/" />
        <main className="relative z-10 flex-1 flex items-center justify-center p-6 font-body text-body-lg text-on-surface-variant">
          <p role="status">{authError || "Verificando acceso..."}</p>
        </main>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div
        data-route="admin"
        data-auth="locked"
        className="min-h-screen flex flex-col silvestre-canvas"
      >
        <AppTopBarSlot title="Administración" backHref="/" />
        <main className="relative z-10 flex-1 max-w-[1320px] w-full mx-auto p-4 flex items-center justify-center">
          <section
            data-slot="admin-passcode-gate"
            className="silvestre-enter silvestre-card-light w-full max-w-[740px] rounded-[22px] border border-outline-variant/90 p-5 grid grid-cols-1 md:grid-cols-2 items-center gap-4"
          >
            <div className="text-center">
              <span className="w-16 h-16 rounded-full bg-gradient-to-br from-roast to-espresso border border-roast/80 text-caramel shadow-[0_10px_24px_-10px_rgba(26,24,22,0.55)] inline-flex items-center justify-center mb-3.5">
                <LockIcon className="w-7 h-7" />
              </span>
              <span className="block font-mono text-[0.68rem] uppercase tracking-[0.16em] text-tertiary">
                Silvestre · Control
              </span>
              <h1 className="font-headline font-semibold text-[1.95rem] leading-tight text-on-surface tracking-[-0.02em] mt-1">
                Acceso encargado
              </h1>
              <p className="font-body text-body-md text-on-surface-variant mt-1">
                Ingresa el PIN o código de acceso
              </p>
            </div>

            <form onSubmit={handleUnlock} className="flex flex-col gap-4">
              <label htmlFor="admin-passcode" className="sr-only">
                PIN / Código de acceso
              </label>

              <div className="relative rounded-[14px] border border-outline bg-surface px-4 min-h-[58px] flex items-center justify-center shadow-[inset_0_2px_4px_rgba(26,24,22,0.06)] focus-within:border-primary focus-within:ring-2 focus-within:ring-tertiary/25">
                <div
                  aria-hidden="true"
                  className="flex items-center justify-center gap-3 pointer-events-none"
                >
                  {[0, 1, 2, 3].map((slot) => {
                    const filled = slot < passcode.length;
                    return (
                      <span
                        key={slot}
                        className={`w-3.5 h-3.5 rounded-full transition-all duration-150 ${
                          filled
                            ? "bg-espresso scale-110"
                            : "bg-transparent border-2 border-outline"
                        }`}
                      />
                    );
                  })}
                  {passcode.length > 4 ? (
                    <span className="font-mono text-[0.72rem] text-tertiary font-semibold tabular-nums ml-1">
                      +{passcode.length - 4}
                    </span>
                  ) : null}
                </div>
                <input
                  id="admin-passcode"
                  type="password"
                  inputMode="numeric"
                  value={passcode}
                  onChange={(event) => {
                    setAuthError(null);
                    setPasscode(event.target.value);
                  }}
                  placeholder="••••"
                  required
                  className="absolute inset-0 w-full h-full opacity-0 cursor-text"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
                  <button
                    key={digit}
                    type="button"
                    onClick={() => appendDigit(digit)}
                    className="min-h-[54px] rounded-[12px] border border-outline-variant/90 bg-surface-low hover:bg-surface-container/80 hover:border-tertiary/50 shadow-[0_2px_6px_-4px_rgba(26,24,22,0.2)] font-mono font-semibold text-[1.2rem] text-on-surface transition-all duration-150 active:scale-[0.96]"
                  >
                    {digit}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setAuthError(null);
                    setPasscode("");
                  }}
                  className="min-h-[54px] rounded-[12px] border border-outline-variant/90 bg-surface-container/80 hover:bg-surface-high font-body text-label-lg text-on-surface-variant hover:text-on-surface transition-all duration-150 active:scale-[0.96]"
                >
                  Borrar
                </button>
                <button
                  type="button"
                  onClick={() => appendDigit("0")}
                  className="min-h-[54px] rounded-[12px] border border-outline-variant/90 bg-surface-low hover:bg-surface-container/80 hover:border-tertiary/50 shadow-[0_2px_6px_-4px_rgba(26,24,22,0.2)] font-mono font-semibold text-[1.2rem] text-on-surface transition-all duration-150 active:scale-[0.96]"
                >
                  0
                </button>
                <button
                  type="submit"
                  className="min-h-[54px] rounded-[12px] silvestre-card-espresso border border-roast text-on-primary font-body font-semibold text-label-lg hover:border-caramel/60 transition-all duration-150 active:scale-[0.96]"
                >
                  Entrar
                </button>
              </div>
            </form>

            {authError ? (
              <p
                role="alert"
                className="md:col-span-2 text-center rounded-[12px] bg-error/10 border border-error/30 px-3 py-2 font-body text-body-md text-error"
              >
                {authError}
              </p>
            ) : null}
          </section>
        </main>
      </div>
    );
  }

  const saveChange: SaveChange = async (operation, message, keepScroll) => {
    if (pending.current) return false;
    pending.current = true;
    readVersion.current++;
    setSaving(true);
    setInlineMove(Boolean(keepScroll));
    setError(null);
    setFeedback(null);
    try {
      await operation();
      setFeedback(message);
      await loadData();
      if (!keepScroll) window.scrollTo(0, 0);
      return true;
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo completar la operación.",
      );
      window.scrollTo(0, 0);
      return false;
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

  return (
    <div
      data-route="admin"
      data-auth="unlocked"
      className="silvestre-canvas flex min-h-screen flex-col"
    >
      <AppTopBarSlot
        title="Administración"
        backHref={section ? "/admin" : "/"}
        backLabel={section ? "Panel" : "Inicio"}
        actions={
          <button
            type="button"
            onClick={() => void handleLock()}
            aria-label="Bloquear administración"
            className="inline-flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-full border border-on-primary/20 px-3 text-label-lg sm:px-5"
          >
            <LockIcon className="size-5 text-caramel" />
            <span className="hidden sm:inline">Bloquear</span>
          </button>
        }
      />
      <main className="relative z-10 mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-3 px-4 py-4 md:px-8">
        <h1 className="border-b border-outline-variant pb-2 font-headline text-headline-lg">
          {section ? sectionTitle(section) : "Panel de administración"}
        </h1>
        {feedback && (
          <p
            role="status"
            className={
              inlineMove
                ? "sr-only"
                : "rounded-md bg-secondary-container px-4 py-3 text-on-secondary-container"
            }
          >
            {feedback}
          </p>
        )}
        {(error || syncError) && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-error/10 px-4 py-3 text-error"
          >
            {error || syncError}
            <button
              className={secondaryButton}
              type="button"
              onClick={() => { setError(null); void loadData(); }}
            >
              Volver a cargar datos
            </button>
          </div>
        )}
        {!section ? (
          <AdminDirectory />
        ) : section === "historial" ? (
          <HistorySection />
        ) : snapshot ? (
          <fieldset disabled={saving} aria-busy={saving} className="min-w-0">
            {section === "equipo" && (
              <StaffSection
                names={snapshot.staffNames}
                saveChange={saveChange}
              />
            )}
            {section === "checklists" && (
              <ChecklistSection
                items={snapshot.checklistItems}
                saveChange={saveChange}
              />
            )}
            {(section === "barra" || section === "cocina") && (
              <RecipeSection
                station={section}
                recipes={snapshot.recipes}
                saveChange={saveChange}
              />
            )}
            {section === "calibracion" && (
              <CalibrationSection
                key={snapshot.calibrationSpec.updatedAt}
                spec={snapshot.calibrationSpec}
                saveChange={saveChange}
              />
            )}
            {section === "reinicio" && (
              <ResetSection
                runs={snapshot.checklistRuns}
                saveChange={saveChange}
              />
            )}
          </fieldset>
        ) : (
          !error && !syncError && <p role="status">Cargando datos…</p>
        )}
      </main>
    </div>
  );
}
