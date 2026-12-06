const js = require("@eslint/js");
const globals = require("globals");

module.exports = [
  { ignores: ["coverage/**", "node_modules/**", "public/**", "evidencias/**"] },
  js.configs.recommended,
  {
    files: ["**/*.js"],
    languageOptions: { ecmaVersion: 2022, sourceType: "commonjs", globals: { ...globals.node, ...globals.jest } },
    rules: { "no-unused-vars": ["error", { argsIgnorePattern: "^_", ignoreRestSiblings: true }] },
  },
  {
    // Script de capturas con Playwright: módulo ES que corre en Node.
    files: ["monitoreo/**/*.mjs"],
    languageOptions: { ecmaVersion: 2022, sourceType: "module", globals: { ...globals.node } },
  },
  {
    // Prueba de carga de k6: módulo ES que corre en el runtime de k6, no en Node.
    files: ["monitoreo/carga.js"],
    languageOptions: { ecmaVersion: 2022, sourceType: "module", globals: { __ENV: "readonly", __VU: "readonly", __ITER: "readonly" } },
  },
];
