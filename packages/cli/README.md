# @nestadmin/cli

Standalone CLI for [`@nestadmin/core`](https://www.npmjs.com/package/@nestadmin/core) — scaffold, eject customizable `*.admin.ts` resources, sync registries, create superusers, and validate production readiness.

## Usage

```bash
npx @nestadmin/cli init
```

Or install as a dev dependency to use the `nestadmin` binary directly:

```bash
pnpm add -D @nestadmin/cli
```

## Commands

| Command | Description |
|---|---|
| `npx @nestadmin/cli init` | Detect package manager & ORM, install `@nestadmin/core` + adapter, and idempotently inject `AdminModule` into `src/app.module.ts` |
| `npx @nestadmin/cli eject [Model]` | Scan `@Entity()` classes, generate `src/admin/resources/<slug>.admin.ts` with Smart Defaults (non-destructive unless `--force`), and sync `admin.registry.ts` |
| `npx @nestadmin/cli sync` | Deterministically rebuild `src/admin/admin.registry.ts` in alphabetical order |
| `npx @nestadmin/cli createsuperuser` | Invoke `auth.createSuperUser` against your compiled NestJS `AppModule` |
| `npx @nestadmin/cli doctor` | Validate setup, NestJS v10/v11/v12 compatibility, registry sync, and production security configuration |

## Documentation

https://github.com/bbal10/nest-admin

## License

MIT
