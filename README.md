# @teqfw/di

<img src="skills/teqfw-di/assets/teqfw.png" alt="TeqFW" width="64">

[![npm version](https://img.shields.io/npm/v/@teqfw/di)](https://www.npmjs.com/package/@teqfw/di)
[![License](https://img.shields.io/npm/l/@teqfw/di)](LICENSE)
[![Agent Skill](https://img.shields.io/badge/Agent%20Skill-included-blue)](skills/teqfw-di/SKILL.md)

> **Human-governed. Agent-built. Agent-ready.**

`@teqfw/di` is a deterministic dependency-resolution Container for native
JavaScript ES modules. It gives applications explicit dependencies and lets the
host choose where modules live and which implementations to use.

## Why use it

Runtime modules declare Dependency Identifiers in `__deps__`; the Container
resolves them using host-owned composition policy. This lets application hosts substitute implementations and evolve modules without
individual registrations for every dependency. Direct imports may be
simpler when runtime composition is unnecessary.

## Getting started

Requires Node.js 20 or newer. Install the package:

```sh
npm install @teqfw/di
```

Create `src/App/Main.mjs` and `src/App/Message.mjs`:

```js
// src/App/Main.mjs
export const __deps__ = {message: "App_Message$"};
export default function Main({message}) {
  return {run: () => message.text};
}
```

```js
// src/App/Message.mjs
export default function Message() {
  return {text: "Hello from TeqFW"};
}
```

Create `main.mjs` at the project root and run `node main.mjs`:

```js
import {fileURLToPath} from "node:url";
import Container from "@teqfw/di";

const container = new Container({
  namespaces: [{prefix: "App_", target: fileURLToPath(new URL("./src/App/", import.meta.url)), defaultExt: ".mjs"}],
});
const app = await container.get("App_Main$");
console.log(app.run()); // Hello from TeqFW
```

The host supplies a JSON-safe configuration DTO to `new Container(config)`,
including namespace mappings and, when needed, ordered policy-producer
identifiers. This is the composition-policy surface. A mapping locates modules:
Node.js can use a filesystem root, while browser hosts can use a URL root.

A Teq address is unprefixed; `node:fs` and `npm:@scope/package` select
Node and npm addressing, while `teq:` is invalid. `$` selects Singleton, `$$`
selects Transient, and `$$$` explicitly selects Direct.

## Statically imported modules

When dynamic import is unavailable, the host may provide statically imported
ES module namespaces separately from the JSON-safe configuration DTO:

```js
import Container from "@teqfw/di";
import * as Main from "./src/App/Main.mjs";
import * as Message from "./src/App/Message.mjs";

const config = {namespaces: [{prefix: "App_", target: "/app", defaultExt: ".mjs"}]};
const modules = new Map([["/app/Main.mjs", Main], ["/app/Message.mjs", Message]]);
const container = new Container(config, {modules});
const app = await container.get("App_Main$");
```

The map keys are the exact specifiers produced by routing, not necessarily the
literal static import strings. The constructor snapshots entries and retains
namespace references. A supplied map, including an empty one, is static-only:
a missing key rejects with its specifier and never falls back to dynamic import.
Omitting `modules` retains the existing dynamic loading behavior. The same
loader supplies configured policy producers and ordinary dependencies. Runtime
modules continue to declare `__deps__`; their dependency graph is separate from
the host's static import graph.

### Minimal MV3 module ServiceWorker

For an extension directory, copy the built browser ESM bundle `dist/esm.js` to
`di.js`, and place these files alongside it. Build the package first with
`npm run rollup` when working from source. `manifest.json`:

```json
{"manifest_version": 3, "name": "DI static modules example", "version": "1.0.0",
 "background": {"service_worker": "worker.js", "type": "module"}}
```

`Message.mjs`:

```js
export default function Message() { return {text: "Hello from a worker"}; }
```

`Main.mjs`:

```js
export const __deps__ = {message: "App_Message$"};
export default function Main({message}) { return {text: message.text}; }
```

`worker.js`:

```js
import Container from "./di.js";
import * as Main from "./Main.mjs";
import * as Message from "./Message.mjs";

const config = {namespaces: [{prefix: "App_", target: "/app", defaultExt: ".mjs"}]};
const modules = new Map([["/app/Main.mjs", Main], ["/app/Message.mjs", Message]]);
const container = new Container(config, {modules});
container.get("App_Main$").then(app => console.log(app.text));
```

The package verifies static module loading in a real Chromium MV3 module
ServiceWorker, as described below. Host-specific integration, including the
PDE extension, requires separate validation.

## Agent Skill

The package includes the version-matched [teqfw-di skill](skills/teqfw-di/SKILL.md).
A host controls discovery and can mount the installed skill in its own catalog:

```sh
mkdir -p .agents/skills
ln -s ../../node_modules/@teqfw/di/skills/teqfw-di .agents/skills/teqfw-di
```

A globally installed skill is also an option; the local mount tracks the
installed package version. Installation does not activate the skill automatically.

## Scope and limitations

The host owns composition policy and must avoid service-locator use. Configuration
locks on the first `get()`; queued entry resolution and deferred Providers impose
ordering constraints. Final-value hardening is shallow. See the skill's
[Container contract details](skills/teqfw-di/references/readme-contracts.md) and
[Container reference](skills/teqfw-di/references/container.md) before integrating.

## Chromium MV3 verification

The optional browser check loads an unpacked MV3 extension in Playwright-managed
Chromium and runs assertions inside its module ServiceWorker. It builds the
browser distribution first; ordinary `npm test` does not require a browser.

```sh
npm install
npx playwright install chromium
npm run test:chrome
```

On Linux, Playwright's browser system dependencies must also be installed; CI
uses `npx playwright install --with-deps chromium`. The fixture copies the
built `dist/esm.js` unchanged into a temporary extension and uses native static
imports. It does not test the PDE extension.

## Part of Tequila Framework

Tequila Framework (TeqFW) is an open-source JavaScript platform for building and
evolving modular web applications with AI coding agents under human direction.
Alex Gusev created and governs the platform; Codex agents write and maintain its
code under his direction. Package Agent Skills give coding agents version-matched
guidance; deployed applications do not require an agent to run.

[TeqFW website](https://teqfw.com/) · [TeqFW packages](https://github.com/teqfw) ·
[ADSM](https://leanpub.com/adsm-en) ·
[Platform Agent Skill on npm](https://www.npmjs.com/package/@flancer32/skill-teqfw-platform) ·
[Alex Gusev](https://wiredgeese.com/) · [GitHub](https://github.com/flancer64)

## License

[Apache License 2.0](LICENSE).
