import { defineConfig, globalIgnores } from "eslint/config";
import next from "eslint-config-next/core-web-vitals";

export default defineConfig([
  ...next,
  globalIgnores([".next/**", "next-env.d.ts", "test-results/**", "playwright-report/**"]),
  {
    // Newer React Compiler rules that existing code does not meet yet.
    files: ["**/*.{js,jsx,mjs,ts,tsx}"],
    rules: { "react-hooks/set-state-in-effect": "warn", "react-hooks/refs": "warn" },
  },
]);
