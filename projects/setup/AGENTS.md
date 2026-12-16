# Tailormap workspaces

Agent instructions for every Angular workspace built on Tailormap: the viewer itself and the
workspaces that build on its published `@tailormap-viewer/*` and `@tailormap-admin/*` libraries
(starter and extension repositories). Shipped in the `@tailormap-viewer/setup` package; a workspace
imports it from its own `AGENTS.md` or `CLAUDE.md` with
`@node_modules/@tailormap-viewer/setup/AGENTS.md`. Facts about one workspace belong in that
workspace's own file.

You are an expert in TypeScript, Angular, and scalable web application development. You write
functional, maintainable, performant, and accessible code following Angular and TypeScript best
practices.

## TypeScript best practices

- Use strict type checking
- Prefer type inference when the type is obvious
- Avoid the `any` type; use `unknown` when type is uncertain

## Angular best practices

- Always use standalone components over NgModules
- Must NOT set `standalone: true` inside Angular decorators. It's the default in Angular v20+.
- Do NOT set `changeDetection: ChangeDetectionStrategy.OnPush` explicitly. `OnPush` is the default
  in Angular v22+.
- Use signals for state management
- For global state, use NgRx (NgRx v22+)
- Implement lazy loading for feature routes
- Do NOT use the `@HostBinding` and `@HostListener` decorators. Put host bindings inside the `host`
  object of the `@Component` or `@Directive` decorator instead
- Use `NgOptimizedImage` for all static images.
  - `NgOptimizedImage` does not work for inline base64 images.

## Accessibility requirements

- **Viewer components in the Tailormap viewer libraries** (`@tailormap-viewer/*`): MUST pass all AXE
  checks and follow all WCAG AA minimums, including focus management, color contrast, and ARIA
  attributes.
- **Additional viewer components in other workspaces** (extensions, often for one customer or
  function): don't make them fully accessible. Add small fixes such as an `aria-label`, alt text or
  a role, but no keyboard navigation, tab order or focus management work. Report what you left out.
- **Admin interface** (`@tailormap-admin/*` and admin pages of extensions): no accessibility
  requirements; don't spend work on it.

## Components

- Keep components small and focused on a single responsibility
- Use `input()` and `output()` functions instead of decorators
- Use `model()` for two-way bound properties with `[(prop)]` syntax instead of pairing `input()`
  with `output()`
- Use `computed()` for derived state
- Use `linkedSignal()` for state derived from multiple reactive sources that must stay synchronized
- Never use inline templates for components. Always use external templates and stylesheets.
- Prefer Signal Forms (`@angular/forms/signals`) for new forms. They are stable in Angular v22+ and
  provide signal-based state, type-safe field access, and schema-based validation
- When not using Signal Forms, prefer Reactive forms instead of Template-driven ones
- Do NOT use `ngClass`, use `class` bindings instead
- Do NOT use `ngStyle`, use `style` bindings instead
- When using external templates/styles, use paths relative to the component TS file.

## Styling

- Material icon buttons and other buttons with a touch target (`.mat-mdc-button-touch-target`, 48px) stick out past
  the button, 4px on every side for a 40px icon button. At the edge of a scroll container without padding (a
  `mat-dialog-content` or a form field's suffix), or in a row lower than 48px, that gives a scrollbar. Keep the
  button that far from the edge (padding on its container, which can also line it up with other icons, or a
  `min-height` of 48px for a row), or clip the container with `overflow-x: clip`.
- A container that may start scrolling when content expands (accordions, expandable rows, dialogs with a fixed
  height) shifts its right-aligned content when the scrollbar appears, in browsers with classic scrollbars such as
  Chrome on Linux and Windows. Use `scrollbar-gutter: stable` on the scroll container instead of hardcoded right
  margins or padding for the scrollbar. It only reserves the space and shows no scrollbar while nothing scrolls.

## State management

- Use signals for local component state
- Use `computed()` for derived state
- Keep state transformations pure and predictable
- Do NOT use `mutate` on signals, use `update` or `set` instead
- Don't read NgRx store state synchronously by subscribing and copying the value out (`let x;
  store.select(s).pipe(take(1)).subscribe(v => x = v); return x;`). It only works because the store
  happens to emit right away, and it silently returns the default when it doesn't. Do the work
  inside the stream, or use `store.selectSignal(selector)()` when you need the value now.

## Templates

- Keep templates simple and avoid complex logic
- Use native control flow (`@if`, `@for`, `@switch`) instead of `*ngIf`, `*ngFor`, `*ngSwitch`
- Use the async pipe to handle observables
- Do not assume globals like (`new Date()`) are available.

## Services

- Design services around a single responsibility
- Use the `providedIn: 'root'` option for singleton services
- Prefer the `@Service` decorator over `@Injectable({providedIn: 'root'})` for new singleton
  services (Angular v22+)
- Use the `inject()` function instead of constructor injection

## General

- Do not restructure the project (renaming/moving files or directories) unless the feature or fix
  requires it.
- Do not change the build system or swap out build tooling.
- Never use deprecated libraries, APIs or methods.
- Add unit tests for new features and bug fixes.
- Document complex logic and non-obvious decisions with TSDoc comments.

## Keep it simple

- Handle the cases that occur in practice, not every case a spec or a type allows. For an
  unsupported rare case, show a clear error or disable the feature instead of handling it.
- Rely on the known behavior of the tailormap-api backend and the map services the viewer uses
  instead of guarding against hypothetical responses. Only send what the backend or service needs.
- Prefer the general error handling over special errors for specific failures. Don't assert on exact
  messages from third-party libraries or servers.
- Don't add caching, retries or extra state for slow or misbehaving external services when a timeout
  or an error does the job.
- Make types and data strict instead of checking defensively, so one check is enough (e.g. a model
  property is `X | null`, not also optional, so `!== null` suffices).
- Don't duplicate validation or tests of what a shared helper or another layer already guarantees.
- Don't write regexes to cover hypothetical input variations; prefer simple string operations or a
  real parser.
- Parse or handle a widely used format (semver, dates, URLs, CSV, XML, GeoJSON, WKT, ...) with a
  well-known library, not hand-written code. Use one already in the dependencies first (Angular,
  RxJS, OpenLayers, the browser APIs); otherwise suggest adding a well-known npm package instead of
  writing it yourself.
- Security is the exception: validate and reject untrusted input completely, also for cases that are
  unlikely in practice.
- When in doubt, write the shortest change and name the cases it doesn't handle, instead of handling
  them.

## Conventions

- **Angular style**: standalone components, directives and pipes (no `@NgModule`s), dependency
  injection via `inject()` (the `@angular-eslint/prefer-inject` rule is enforced), one
  responsibility per class/service. Keep components thin: business logic and data access belong in
  services.
- **Explicit member accessibility** is required on TS members
  (`@typescript-eslint/explicit-member-accessibility`). `any` is disallowed.
- **Naming**: `kebab-case` filenames, `PascalCase` class names.
- **Do not import OpenLayers** (`ol`, `ol/*`) outside the viewer's `map` library; use `MapService`
  from `@tailormap-viewer/map` and its manager objects (layers, tools, tooltips, snapping, events).
  The shared ESLint config enforces this.
- **Do not import `@angular/localize/init` / `$localize`**: it is provided once in the app's
  `polyfills.ts`.
- **Viewer code** must not import from `@tailormap-admin/*`; the admin is lazy-loaded at `/admin`.

## Shared setup and upgrading Tailormap

The workspace's tsconfig, ESLint and Vitest config extend the files in `@tailormap-viewer/setup`
(see its `README.md`). Change them in the viewer's `projects/setup`, not in a workspace.

- Upgrade with `npm run upgrade-tailormap [-- <version>]` (default `latest`; `-- next` for the
  latest release candidate): it installs `@tailormap-viewer/setup` at that version, runs
  `tm-upgrade`, then `npm update`.
- `tm-upgrade` writes the versions of the Tailormap libraries, Angular and the rest of the viewer's
  dependencies, devDependencies and overrides into `package.json`, and records them in
  `tm-project.json`. Don't edit those versions by hand; dependencies the workspace adds itself are
  left alone. `npx tm-upgrade --check` fails when `package.json` is out of sync.
- A change that needs a viewer change that isn't released yet: release a candidate of the viewer
  packages (tag `next`), upgrade to it, and commit the upgrade with the change. A breaking viewer
  change (a removed or newly required property) can only land together with the upgrade to a version
  that has it.

## Backend

The viewer is a pure frontend. Its backend is **tailormap-api** (Java / Spring Boot,
https://github.com/Tailormap/tailormap-api), reached at `/api`; extensions may add their own
backends at `/api/<name>`. The dev server proxies these to a remote host or, with
`PROXY_USE_LOCALHOST=true`, a local one (see the workspace's `proxy.config.js`), so frontend work
needs no local backend. The TypeScript API models are written by hand to match the API's OpenAPI
definitions, not generated: a change to the API contract needs a matching change in the models.

## Viewer runtime behavior

- **Mobile layout**: in an application with the mobile layout feature enabled, the viewer uses the
  mobile layout (no side menu or panels, a bottom menubar instead) when `(min-device-width: 700px)`
  does not match at page load (`BrowserHelper.isMobile`). Resizing the window afterwards doesn't
  switch layouts. When testing in a browser (including an agent's browser pane or a headless
  browser), use a desktop-sized viewport and reload after resizing, or a component that only shows
  in the side panel seems missing. The `mobile` bookmark fragment (`0`/`1`) forces the layout off or
  on.

## Testing

Tests run on **Vitest** via Angular's `@angular/build:unit-test` builder (`ng test <project>`), with
the shared config from `@tailormap-viewer/setup`:

- `vitest-base.config.mjs` sets `isolate: false` on purpose: spec files share one module graph and
  one set of globals per worker, which halves the test run. Keep it that way; when a spec only
  passes in isolation, fix the spec so it leaves no state behind for the next file. The spec-file
  lint rules of the shared ESLint config flag the known ways a spec leaks state.
- `test-setup.mjs` runs before every spec file: loads `zone.js/testing`, registers
  `@testing-library/jest-dom` matchers, stubs `ResizeObserver` / `IntersectionObserver` /
  `EventSource` / `localStorage` / `sessionStorage` / `scrollTo`, in a global `beforeEach` adds
  `MatIconTestingModule` and disables Material animations, and in a global `afterEach` restores real
  timers, restores `vi.spyOn` spies and resets every selector a `MockStore` overrode. Specs don't
  need to import `MatIconTestingModule` or set up these stubs themselves.
- Global setup (`test-globals.mjs`) forces `TZ=UTC`.

Conventions:

- Specs live next to the code as `*.spec.ts`. Import test APIs explicitly: `import { describe, test,
  expect, vi } from 'vitest';`.
- Use `vi.fn()`, `vi.spyOn()`, `vi.useFakeTimers()`, never `jest.*`. Stub dependencies through DI
  providers or `vi.spyOn`; a module mock (`vi.mock`) is skipped when another spec in the same worker
  loaded that module first.
- Put helpers shared between specs in a `*.mock.ts` or `*.helper.ts` file, and stub globals with
  `Object.defineProperty(..., { configurable: true })` so later specs can stub them again.
- **Components**: render with `render(Component, { imports, providers, inputs, configureTestBed })`
  from `@testing-library/angular`, query via `screen` (prefer `getByRole` / `findByRole` /
  `getByText`) and assert with jest-dom matchers (`toBeInTheDocument`, `toHaveTextContent`, ...).
  Simulate interaction with `await userEvent.click(...)` / `await userEvent.type(...)` from
  `@testing-library/user-event`; use `await waitFor(...)` or `findBy*` for async updates. To
  shallow-render, use `configureTestBed: tb => tb.overrideComponent(Comp, { set: { imports: [...],
  schemas: [NO_ERRORS_SCHEMA] } })`.
- **Services / effects**: use `TestBed.configureTestingModule` + `TestBed.inject(...)`. For HTTP
  services use `provideHttpClient()` + `provideHttpClientTesting()` and `HttpTestingController`.
- **NgRx**: `provideMockStore({ initialState, selectors: [{ selector, value }] })` from
  `@ngrx/store/testing` (or `createMockStore(...)` when you need the instance directly). Change
  values per test with `store.overrideSelector(...)` followed by `store.refreshState()`. Capture
  dispatches with `store.dispatch = vi.fn()` or `vi.spyOn(store, 'dispatch')`.
- **Map**: never construct a real `MapService` / OpenLayers map in a test; provide a mocked
  `MapService` whose methods are `vi.fn()`s returning observables.
- **API**: provide the mock implementations behind the injection tokens instead of hitting the
  network, e.g. `{ provide: TAILORMAP_API_V1_SERVICE, useClass: TailormapApiV1MockService }` from
  `@tailormap-viewer/api` (`TailormapAdminApiV1MockService` from `@tailormap-admin/admin-api`), with
  the exported mock data.
