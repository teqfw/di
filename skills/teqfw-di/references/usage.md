# Usage Patterns

## Runtime module declaration

Use the hierarchical export-scoped `__deps__` form for new runtime modules. The
module has no static ES imports for its runtime dependencies.

```js
export const __deps__ = {
  default: {
    clock: "App_Time_Clock$",
  },
};

export default function App_Feature({clock}) {
  return {
    now() {
      return clock.now();
    },
  };
}
```

The key under `default` is the producer parameter name. A named producer uses
its named export as the outer key. A flat declaration is supported only for a
default-export-only module; omit `__deps__` when there are no dependencies.

## Deferred runtime dependency

```js
export const __deps__ = {
  default: {workspace: "~App_Workspace$"},
};

export default function Feature({workspace}) {
  return {
    async open() {
      const value = await workspace.resolve();
      return value.open();
    },
  };
}
```

The frozen Provider has only `resolve()` and exposes no Container. Creating
`Feature` validates the identifier but does not preprocess, load, or traverse
the target. Invoke `open()` from application work after the creating entry
settles. Each call creates a new FIFO entry with empty ancestors, ordinary
preprocessing once, shared Container policy and Singleton cache, and mandatory
final-value hardening. The Provider itself caches no result; `~...$$` produces
a fresh Transient value per successful call. Public and policy identifiers
reject `~`. Awaiting `workspace.resolve()` during resolution of an active entry
in the same Container is an application error: the Provider request waits for
that entry, which is waiting for the Provider, and the queue stays blocked. The
Container does not detect or throw for this error. Call it after the entry settles;
the same rule applies to awaiting a later `get()` from that Container.

## Staged entries in a Node.js Composition Root

```js
import path from "node:path";
import {fileURLToPath} from "node:url";
import Container from "@teqfw/di";

const hostDir = path.dirname(fileURLToPath(import.meta.url));
const container = new Container({
  namespaces: [{prefix: "App_", target: path.join(hostDir, "src/App"), defaultExt: ".mjs"}],
});

const app = await container.get("App_Main$");
await app.start();
const command = await container.get("App_Command_Selected$");
await command.run();
```

The entries are deliberate phases, not arbitrary lookup. Each entry's declared
children resolve recursively through `__deps__` in its own graph; both entries
share the configured policy and Container-scoped Singleton values.

Public and Provider requests may be submitted concurrently. Their execution
is serialized in request order, for example these deliberate composition phases:

```js
const bootstrap = container.get("App_Bootstrap$");
const plugin = container.get("App_Plugin$");
const [bootstrapValue, pluginValue] = await Promise.all([bootstrap, plugin]);
```

Only one entry graph executes at a time. A failed entry rejects its own Promise
and the next request still runs; preparation failure rejects all waiting
requests and makes the Container unusable.

## Package-backed namespace composition

Use Node.js registries only in a Node.js Composition Root. Put every derived
mapping in the DTO before Container construction.

```js
import fs from "node:fs/promises";
import path from "node:path";
import Container from "@teqfw/di";
import NamespaceRegistry from "@teqfw/di/node/registry/namespace";

const appRoot = "/absolute/path/to/application";
const mappings = await new NamespaceRegistry({fs, path, appRoot}).build();
const container = new Container({
  namespaces: mappings.map(({prefix, dirAbs, ext}) => ({prefix, target: dirAbs, defaultExt: ext})),
});

const app = await container.get("App_Main$");
```

A package publishes mappings in the canonical array at
`package.json#teqfw.fw.di.namespaces`. Only this namespace declaration array is
interpreted. `appRoot` is the absolute
application root containing its `package.json`. Browser-reachable modules must
not import either registry.

The registry reads the host and TeqFW packages installed immediately under its
`node_modules`, including scoped and CLI-only packages. Nested and ancestor
installations are outside discovery. Both runtime and development declarations
order only discovered participants. Distinct physical participants claiming a
prefix fail; equivalent declarations in one package are deduplicated. Explicit
additional mappings may be supplied by the Composition Root.

## Browser-compatible ESM

The same runtime declaration can use a URL-backed Teq Namespace Mapping:

```js
import Container from "https://cdn.jsdelivr.net/npm/@teqfw/di@2/+esm";

const container = new Container({
  namespaces: [{prefix: "App_", target: "https://cdn.example.com/app", defaultExt: ".mjs"}],
});

const app = await container.get("App_Main$");
```

This does not make Node addresses browser-compatible. Do not pull Node registry
utilities into browser code.

## Test substitution

Use separate test-only setup for Container composition tests:

```js
const container = new Container({
  namespaces: [{prefix: "App_", target: fixtureRoot, defaultExt: ".mjs"}],
});
container.enableTestMode();
container.register("App_Data_Repository$", mockRepository);

const app = await container.get("App_Main$");
```

Enable test mode and register substitutions before the first `get()`. A value
may be any runtime JavaScript value; it is intentionally outside the JSON-safe
DTO. The first `get()` applies the complete configured
preprocessing policy to each registered specifier, then lookup uses its
effective dependency identity. A canonicalization failure fails preparation;
the returned substitution otherwise still passes through the applicable output
boundary.

## Updating from 2.11

Pass mappings and policy producers to `new Container(config)` instead of the
removed configuration builders. Import Namespace Registry from
`@teqfw/di/node/registry/namespace` and move package namespace declarations to
the `teqfw.fw.di.namespaces` array; the old source import and
`teqfw.namespaces` fallback have been removed. Account for FIFO entry ordering
and shallow freezing of final objects and functions delivered by Container.
