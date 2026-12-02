// @ts-check
const path = require('node:path');
const eslint = require('@eslint/js');
const tseslint = require('typescript-eslint');
const angular = require('angular-eslint');
const stylistic = require('@stylistic/eslint-plugin');
const importPlugin = require('eslint-plugin-import');
const vitestPlugin = require('@vitest/eslint-plugin');
const { getInvalidImportsRule } = require('./eslint-custom-rules');

/**
 * @typedef {Object} TailormapEslintProject
 * @property {string} dir Project directory relative to rootDir, e.g. 'projects/core'.
 * @property {string[]} tsconfigs tsconfig files (relative to dir) used for type-aware linting.
 * @property {[string, boolean?, boolean?]} [importsRuleArgs] Arguments for getInvalidImportsRule: own package name
 *   (imports from it are circular), whether OpenLayers imports are allowed, whether admin imports are allowed.
 *   Omit to skip the no-restricted-imports rule for this project.
 * @property {Record<string, unknown>} [rules] Extra rules for this project, e.g. its own selector prefix or
 *   no-restricted-imports rule. Applied after the rule from importsRuleArgs.
 */

/**
 * @typedef {Object} TailormapEslintOptions
 * @property {string} rootDir Workspace root, pass `__dirname` from eslint.config.js.
 * @property {TailormapEslintProject[]} projects One entry per library/app project.
 * @property {string[]} [ignores] Extra ignore globs, e.g. generated environment files.
 * @property {string} [selectorPrefix] Component and directive selector prefix, default 'tm'.
 */

/**
 * Creates the ESLint flat config shared by Tailormap workspaces. Extra config blocks passed after the
 * options are appended, so a workspace can add or override rules.
 *
 * @param {TailormapEslintOptions} options
 * @param {...import('typescript-eslint').ConfigArray[number]} extraConfigs
 */
function createTailormapEslintConfig(options, ...extraConfigs) {
  const { rootDir, projects, ignores = [], selectorPrefix = 'tm' } = options;
  return tseslint.config(
    {
      ignores,
    },
    {
      files: ['**/*.ts'],
      extends: [
        eslint.configs.recommended,
        ...tseslint.configs.recommended,
        ...angular.configs.tsRecommended,
      ],
      processor: angular.processInlineTemplates,
      plugins: {
        import: importPlugin,
        '@stylistic': stylistic,
      },
      languageOptions: {
        globals: {
          $localize: 'readonly',
        },
      },
      rules: {
        '@angular-eslint/component-selector': [
          'error',
          {
            type: 'element',
            prefix: selectorPrefix,
            style: 'kebab-case',
          },
        ],
        '@typescript-eslint/no-explicit-any': 'off',
        '@angular-eslint/directive-selector': [
          'error',
          {
            type: 'attribute',
            prefix: selectorPrefix,
            style: 'camelCase',
          },
        ],
        '@typescript-eslint/explicit-member-accessibility': [
          'error',
          {
            accessibility: 'explicit',
            overrides: {
              constructors: 'off',
            },
          },
        ],
        'no-unused-vars': 'off',
        '@typescript-eslint/no-unused-vars': [
          'error',
          {
            caughtErrors: 'none',
            args: 'after-used',
            argsIgnorePattern: '^_',
          },
        ],
        'arrow-parens': ['off', 'always'],
        'comma-dangle': 'off',
        '@stylistic/comma-dangle': ['error', 'always-multiline'],
        'no-shadow': 'off',
        '@typescript-eslint/no-shadow': 'error',
        'no-underscore-dangle': 'off',
        'import/no-default-export': 'error',
        'import/order': 'off',
        'arrow-body-style': 'off',
        semi: 'off',
        '@stylistic/semi': 'error',
        '@stylistic/member-ordering': 'off',
        '@typescript-eslint/naming-convention': [
          'error',
          {
            selector: 'variable',
            format: ['camelCase', 'UPPER_CASE'],
          },
          {
            selector: ['objectLiteralProperty', 'classProperty'],
            format: ['camelCase', 'UPPER_CASE', 'snake_case'],
            leadingUnderscore: 'allowSingleOrDouble',
          },
        ],
        'space-before-function-paren': 'off',
        '@stylistic/space-before-function-paren': [
          'error',
          {
            anonymous: 'always',
            named: 'ignore',
            asyncArrow: 'always',
          },
        ],
        '@angular-eslint/prefer-standalone': 'off',
        'object-curly-spacing': ['error', 'always'],
        'no-array-constructor': ['error'],
        'array-bracket-spacing': [
          'error',
          'always',
          {
            arraysInArrays: false,
            objectsInArrays: false,
            singleValue: false,
          },
        ],
        'comma-spacing': [
          'error',
          {
            before: false,
            after: true,
          },
        ],
        'max-len': ['error', 180],
        '@stylistic/member-delimiter-style': [
          'error',
          {
            multiline: {
              delimiter: 'semi',
              requireLast: true,
            },
            singleline: {
              delimiter: 'semi',
              requireLast: false,
            },
          },
        ],
      },
    },
    {
      files: ['**/*.spec.ts', '**/*.mock.ts'],
      plugins: {
        '@vitest': vitestPlugin,
      },
      languageOptions: {
        globals: vitestPlugin.environments.env.globals,
      },
      rules: {
        'no-unused-vars': 'off',
        '@typescript-eslint/no-unused-vars': 'off',
        '@typescript-eslint/ban-ts-comment': 'off',
        '@typescript-eslint/no-empty-function': 'off',
        '@vitest/prefer-importing-vitest-globals': 'error',
        // Specs run with `isolate: false` (vitest-base.config.mjs) and share one module graph per worker, so
        // a `vi.mock` is ignored when another spec loaded the module first. Mock via DI / `vi.spyOn` instead.
        '@vitest/no-restricted-vi-methods': ['error', {
          mock: 'Module mocks are unreliable with `isolate: false`; use DI or vi.spyOn. Only if the spec passes in every file order, disable this rule with a reason.',
          doMock: 'Module mocks are unreliable with `isolate: false`; use DI or vi.spyOn.',
        }],
        'no-restricted-syntax': ['error',
          {
            // An un-awaited findBy* checks nothing and rejects later, while another spec is running.
            selector: 'CallExpression[callee.name="expect"] > CallExpression.arguments[callee.property.name=/^find(All)?By/]',
            message: 'Await findBy* queries: `expect(await screen.findBy...(...))`.',
          },
          {
            // A spec imported by another spec has its tests registered only once, so the importing file loses them.
            selector: 'ImportDeclaration[source.value=/\\.spec$/]',
            message: 'Do not import from a spec file; move shared helpers to a *.mock.ts or *.helper.ts file.',
          },
          {
            // Globals stubbed with defineProperty stay for later spec files; non-configurable ones cannot be stubbed again.
            selector: 'CallExpression[callee.object.name="Object"][callee.property.name="defineProperty"]'
              + '[arguments.0.type!="ObjectExpression"]:not(:has(Property[key.name="configurable"]))',
            message: 'Pass `configurable: true` when stubbing a global with Object.defineProperty (specs share globals with `isolate: false`).',
          },
        ],
      },
    },
    {
      files: ['**/*.html'],
      extends: [
        ...angular.configs.templateRecommended,
      ],
      rules: {},
    },
    // Per-project overrides: type-aware parserOptions.project + the "no-restricted-imports"
    // rule that prevents circular/forbidden imports between the workspace's libraries.
    ...projects.map(({ dir, tsconfigs, importsRuleArgs, rules = {} }) => ({
      files: [`${dir}/**/*.ts`],
      languageOptions: {
        parserOptions: {
          project: tsconfigs,
          tsconfigRootDir: path.join(rootDir, dir),
        },
      },
      rules: {
        ...(importsRuleArgs ? { 'no-restricted-imports': ['error', getInvalidImportsRule(...importsRuleArgs)] } : {}),
        ...rules,
      },
    })),
    ...extraConfigs,
  );
}

module.exports = {
  createTailormapEslintConfig,
  getInvalidImportsRule,
};
