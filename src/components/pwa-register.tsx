"use client";
import { useEffect } from "react";

/** Registra el service worker (solo en producción) para poder instalar la app. */
export function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
