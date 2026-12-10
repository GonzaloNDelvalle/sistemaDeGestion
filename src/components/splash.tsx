"use client";
import { useEffect, useState } from "react";
import { Logo } from "@/components/logo";

/** Pantalla de entrada: logo sobre el color de marca, entra con una escala suave y se va sola en 1,5 s.
 *  Se muestra una vez por sesión del navegador (no en cada pantalla). */
export function Splash({ logoUrl, name }: { logoUrl: string; name: string }) {
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (sessionStorage.getItem("splash-seen")) { setGone(true); return; }
    sessionStorage.setItem("splash-seen", "1");
    const t = setTimeout(() => setGone(true), 1500);
    return () => clearTimeout(t);
  }, []);
  if (gone) return null;
  return (
    <div className="splash" aria-hidden="true">
      <Logo src={logoUrl} name={name} height={96} className="splash-logo" />
    </div>
  );
}
