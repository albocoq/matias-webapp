"use client";

import { useEffect, useState } from "react";

interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function ServiceWorkerRegistrar() {
  const [offline, setOffline] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [installing, setInstalling] = useState(false);
  const [registrationError, setRegistrationError] = useState(false);

  useEffect(() => {
    const updateConnection = () => setOffline(!navigator.onLine);
    const handleInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const installed = () => setInstallPrompt(null);
    updateConnection();
    window.addEventListener("online", updateConnection);
    window.addEventListener("offline", updateConnection);
    window.addEventListener("beforeinstallprompt", handleInstallPrompt);
    window.addEventListener("appinstalled", installed);

    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
        setRegistrationError(true);
      });
    }

    return () => {
      window.removeEventListener("online", updateConnection);
      window.removeEventListener("offline", updateConnection);
      window.removeEventListener("beforeinstallprompt", handleInstallPrompt);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);

  const install = async () => {
    if (!installPrompt || installing) return;
    setInstalling(true);
    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
    } catch {
      setRegistrationError(true);
    } finally {
      setInstallPrompt(null);
      setInstalling(false);
    }
  };

  return (
    <>
      {offline && (
        <p role="status" className="bg-tertiary-container text-on-tertiary-container px-4 py-3 text-center text-body-md">
          Sin conexión a internet. Si usas datos compartidos, espera a recuperar la conexión antes de guardar.
        </p>
      )}
      {registrationError && (
        <p role="status" className="bg-tertiary-container text-on-tertiary-container px-4 py-3 text-center text-body-md">
          No se pudo preparar la instalación. Recarga la página para volver a intentarlo.
        </p>
      )}
      {installPrompt && (
        <div className="flex items-center justify-center gap-3 bg-surface-low px-4 py-2">
          <button type="button" disabled={installing || offline} onClick={() => void install()} className="min-h-12 rounded-md bg-primary px-5 text-on-primary disabled:opacity-50">
            Instalar Silvestre
          </button>
          <button type="button" onClick={() => setInstallPrompt(null)} className="min-h-12 px-4 text-on-surface">
            Ahora no
          </button>
        </div>
      )}
    </>
  );
}
