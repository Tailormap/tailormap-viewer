# @tailormap-viewer/setup

Shared project setup for Angular workspaces built on Tailormap (tailormap-starter and extension repositories),
released together with the `@tailormap-viewer/*` libraries.

## Upgrading a workspace

```bash
npm install -D -E --prefer-online @tailormap-viewer/setup@latest
npx tm-upgrade
npm update
```

Workspaces have this as `npm run upgrade-tailormap [-- <version>]`. `npm update` installs the new versions and also
updates the other packages in `package-lock.json` within their version ranges, so each Tailormap upgrade refreshes the
lock file. Prefer it over deleting `package-lock.json`, which re-resolves the whole tree at once.

`tm-upgrade` writes the dependency versions of the Tailormap release into `package.json`: the Tailormap libraries,
Angular, the build, lint and test tooling, and everything else the viewer uses. Dependencies the workspace adds itself
are left alone. The managed names are recorded per section (`dependencies`, `devDependencies`, `overrides`) in
`tm-project.json`, so an entry Tailormap drops from a section is removed again.

The Tailormap libraries get the version they had when this package was published. Usually that is the same version,
but a release candidate of only this package (to try a change in this setup) keeps them at the last release, so
`npm run upgrade-tailormap -- <version>` (or `-- next`) also works for that.

npm refuses an override for a package that is also a direct dependency with a different spec (`EOVERRIDE`). When one
of Tailormap's overrides collides with a dependency of the workspace like that, `tm-upgrade` stops without changing
anything: remove the dependency or give it the same spec.

`npx tm-upgrade --check` changes nothing and exits with code 1 when `package.json` is not in sync (for CI).

## Config files

| File | Use |
|---|---|
| `tsconfig.base.json` | `"extends": "@tailormap-viewer/setup/tsconfig.base.json"` in the root `tsconfig.json`, which adds `outDir` and `paths` |
| `eslint.config.factory.js` | `createTailormapEslintConfig({ rootDir: __dirname, projects: [...] }, ...extraConfigs)` in `eslint.config.js` |
| `vitest-base.config.mjs` | re-export from the root `vitest-base.config.ts` (the Angular unit-test builder only looks for that name) |
| `test-setup.mjs` | import from the root `test-setup.ts`, after the app polyfills |
| `proxy.config.factory.js` | `proxy(remoteHost, localPort)` for each context in the dev server's `proxy.config.js`, see below |

## Agent instructions

`AGENTS.md` holds instructions for coding agents that apply to every Tailormap workspace (conventions, upgrading,
viewer runtime behavior, testing). Import it from the workspace's own `AGENTS.md` or `CLAUDE.md`:

```markdown
@node_modules/@tailormap-viewer/setup/AGENTS.md
```

Claude Code follows `@` imports; for other agents, point to the file in the workspace's instructions.

## Dev server proxy

`proxy(remoteHost, localPort)` proxies to `https://<remoteHost>`, or to `http://127.0.0.1:<localPort>` with
`PROXY_USE_LOCALHOST=true`. It rewrites the `Location` header of redirects (login and logout) and the absolute URLs in
JSON responses (app logo, layer proxy and legend URLs), which the API builds from the remote host name, to the dev
server. Put the more specific paths first:

```js
const { proxy } = require('@tailormap-viewer/setup/proxy.config.factory');

module.exports = {
  '/api/my-extension': proxy('my-extension.example.com', 8081),
  '/api': proxy(process.env.PROXY_REMOTE || 'snapshot.tailormap.nl', 8080),
};
```
