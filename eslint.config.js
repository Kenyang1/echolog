// https://docs.expo.dev/guides/using-eslint/
// Expo SDK 54 uses the ESLint flat config format (SDK 53 onwards).
// CommonJS is correct here: package.json has no "type": "module".
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: [
      // Dependencies (node_modules is also ignored by ESLint's defaults,
      // listed explicitly for clarity and for nested copies under tmp/).
      'node_modules/*',
      // Expo build/cache output
      '.expo/*',
      'dist/*',
      'web-build/*',
      // Generated native folders (gitignored; present after `expo prebuild`)
      'android/*',
      'ios/*',
      // Design mockups (vanilla JS, not app code) and Deno Edge Functions
      // (npm:/jsr: specifiers Node's resolver can't follow; tsconfig excludes
      // supabase/ for the same reason — use `deno lint` there instead)
      'design/*',
      'supabase/functions/*',
      // Repo-local generated artifacts and scratch space
      'output/*',
      'tmp/*',
    ],
  },
]);
