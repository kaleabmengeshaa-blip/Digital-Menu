import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    "**/.next/**",
    "**/src/generated/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "Project/**",
  ]),
]);

export default eslintConfig;