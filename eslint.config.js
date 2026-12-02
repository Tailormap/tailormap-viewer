// @ts-check
// Shared rules live in @tailormap-viewer/setup (projects/setup), consumed here by relative path.
const { createTailormapEslintConfig } = require('./projects/setup/eslint.config.factory');

module.exports = createTailormapEslintConfig({
  rootDir: __dirname,
  // The generated environment files are excluded from linting entirely.
  ignores: [
    'projects/app/**/environment*.ts',
  ],
  projects: [
    { dir: 'projects/app', tsconfigs: ['tsconfig.app.json', 'tsconfig.spec.json'], importsRuleArgs: ['@tailormap-viewer/app'] },
    { dir: 'projects/core', tsconfigs: ['tsconfig.lib.json', 'tsconfig.spec.json'], importsRuleArgs: ['@tailormap-viewer/core'] },
    { dir: 'projects/api', tsconfigs: ['tsconfig.lib.json', 'tsconfig.spec.json'], importsRuleArgs: ['@tailormap-viewer/api'] },
    { dir: 'projects/shared', tsconfigs: ['tsconfig.lib.json', 'tsconfig.spec.json'], importsRuleArgs: ['@tailormap-viewer/shared'] },
    { dir: 'projects/map', tsconfigs: ['tsconfig.lib.json', 'tsconfig.spec.json'], importsRuleArgs: ['@tailormap-viewer/map', true] },
    { dir: 'projects/admin-core', tsconfigs: ['tsconfig.lib.json', 'tsconfig.spec.json'], importsRuleArgs: ['@tailormap-admin/admin-core', false, true] },
    { dir: 'projects/admin-api', tsconfigs: ['tsconfig.lib.json', 'tsconfig.spec.json'], importsRuleArgs: ['@tailormap-admin/admin-api', false, true] },
  ],
});
