# distribution.md

## Installed Location

The package publishes the version-matched skill at `node_modules/@teqfw/di/skills/teqfw-di/`. Load `SKILL.md` as its entry point. Every required reference is below that directory and describes the installed package version.

## Host-Owned Mounting

The host project decides whether and how to make the skill discoverable. Installation performs no `postinstall` mutation, creates no links, and does not modify host agent configuration.

A host using an `.agents/skills/` catalog can mount the installed skill explicitly:

```sh
mkdir -p .agents/skills
ln -s ../../node_modules/@teqfw/di/skills/teqfw-di .agents/skills/teqfw-di
```

Preserve host-project instructions and cognitive context as the authority for application intent and architecture.

A globally installed skill is another discovery option; a local mount keeps the
guidance aligned with the installed package version.
