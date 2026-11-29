import { FlatCompat } from "@eslint/eslintrc";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    rules: {
      // GEN-02: no raw user input should ever be trusted without a schema.
      "no-restricted-syntax": [
        "warn",
        {
          selector:
            "CallExpression[callee.object.name='dangerouslySetInnerHTML']",
          message: "Sanitize with DOMPurify before injecting HTML (WEB-02).",
        },
      ],
    },
  },
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "playwright-report/**",
      "test-results/**",
      "docs/**",
      "backend/**",
      "mobile/**",
      "infra/**",
      "next-env.d.ts",
    ],
  },
];

export default eslintConfig;
