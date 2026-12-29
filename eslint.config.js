import js from '@eslint/js';
import globals from 'globals';
export default [
  js.configs.recommended,
  { languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: { ...globals.browser, ...globals.node, __APP_VERSION__: 'readonly', XRRigidTransform: 'readonly', XRWebGLLayer: 'readonly' } },
    rules: { 'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }], 'no-empty': ['error', { allowEmptyCatch: true }] } },
  { ignores: ['.tmp/**', 'dist/', 'node_modules/'] }
];
