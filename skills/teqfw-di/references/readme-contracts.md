# Container contract details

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
