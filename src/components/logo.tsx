import type { CSSProperties } from "react";

/** Logo del negocio como máscara: toma el color del texto que lo rodea (marca, o claro sobre fondo de marca).
 *  Sirve cualquier PNG con fondo transparente. */
export function Logo({ src, name, height = 30, className = "" }: { src: string; name: string; height?: number; className?: string }) {
  const style = { height, "--logo": `url(${JSON.stringify(src)})` } as CSSProperties;
  return <span role="img" aria-label={name} className={`logo-mark ${className}`} style={style} />;
}
