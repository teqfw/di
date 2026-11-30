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
resolves them using host-owned composition policy. This enables late binding
without individual registrations for every module. Direct imports may be
simpler when runtime composition is unnecessary.

## Getting started

Requires Node.js 20 or newer. Install the package:

```sh
npm install @teqfw/di
```

Create `src/App/Main.mjs` and `src/App/Message.mjs`:

```js
// src/App/Main.mjs
export const __deps__ = {default: {message: "App_Message$"}};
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

Teq addresses are unprefixed; `node:fs` and `npm:@scope/package` select other address kinds,
and `teq:` is invalid. Namespace mappings apply only to Teq addresses. Direct
selection exposes an export as-is; `$` selects a Singleton producer, `$$` a
Transient producer, and `$$$` explicitly selects Direct.

The first `get()` locks and prepares configuration once. Public `get()` and
Provider requests share a FIFO queue, including during preparation, with one
entry graph active at a time and shared Container-scoped Singletons. Entry
failures are isolated; preparation failure makes the Container unusable and
rejects waiting requests. Later entries support staged or lazy composition,
not arbitrary service lookup. A declaration-only `~` creates a frozen Provider
without preprocessing or loading its target. Call `resolve()` after the creating
entry settles: awaiting it during an active entry on the same Container
deadlocks the queue, as does awaiting a later `get()` there.

Final values settle before ordinary objects and functions are shallow-frozen.
Custom hardening is synchronous, cannot return a deferred replacement or disable
freezing. Primitives and frozen values are preserved, and ES module namespace
objects retain native semantics; a freeze failure ends its entry. Nested objects
and closure state are not protected. Optional console logging is separate from
structured introspection, which exposes Dependency Graphs, Resolution Traces,
and Resolution Explanations. The skill covers these contracts and integration
in detail.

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
