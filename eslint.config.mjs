import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Reglas nuevas del compilador de React: marcan patrones que hoy funcionan (diálogos con ref, estado en efectos).
  // Quedan como aviso hasta refactorizarlas pantalla por pantalla; el resto de los errores sigue frenando el CI.
  { rules: { "react-hooks/set-state-in-effect": "warn", "react-hooks/refs": "warn" } },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
