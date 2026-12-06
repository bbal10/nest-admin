# @nestadmin

**Zero-Config + Progressive Eject** native admin panel for **NestJS** (v10, v11 & v12).

- **Zero-Config Instant Start (< 2 min):** Mount `AdminModule.forRoot()` and every ORM entity appears at `/admin` with automatic sensitive-field masking, smart default columns, search, sort, filters, pagination, and CRUD.
- **Progressive Eject:** Generate `*.admin.ts` only for resources needing custom `@AdminDisplay` columns, `@AdminAction` bulk actions, or lifecycle hooks — with full NestJS Dependency Injection.
- **Zero Runtime Bundler:** Server-side typed TSX (`@kitajs/html`) + bundled HTMX + Alpine.js + pre-compiled Tailwind CSS v4 (< 45 KB gzipped total). Dual CJS + ESM output.
- **Express & Fastify Parity:** Works identically on Express and Fastify without requiring `cookie-parser`, `@fastify/cookie`, `@fastify/formbody`, or `serve-static`.

---

## Quickstart (Zero-Config)

```bash
npx @nestadmin/cli init
```

Or install manually:

```bash
pnpm add @nestadmin/core @nestadmin/typeorm
```

```ts
// src/app.module.ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminModule } from '@nestadmin/core';
import { TypeOrmAdapter } from '@nestadmin/typeorm';

@Module({
  imports: [
    TypeOrmModule.forRoot({ /* ... */ }),
    AdminModule.forRoot({
      title: 'My Admin',
      adapter: TypeOrmAdapter.create(),
      autoDiscoverAll: true,
    }),
  ],
})
export class AppModule {}
```

Start your NestJS server and visit `http://localhost:3000/admin`.

---

## Progressive Eject (Customizing a Resource)

```bash
npx @nestadmin/cli eject User
```

```ts
// src/admin/resources/user.admin.ts
import { Injectable } from '@nestjs/common';
import { Admin, AdminAction, AdminDisplay, BaseAdmin, ui } from '@nestadmin/core';
import { User } from '../../users/user.entity';
import { MailService } from '../../mail/mail.service';

@Admin(User)
@Injectable()
export class UserAdmin extends BaseAdmin<User> {
  constructor(private readonly mailService: MailService) {
    super();
  }

  override group = 'User Management';
  override listDisplay = ['id', 'email', 'statusBadge', 'createdAt'];

  @AdminDisplay({ label: 'Status' })
  statusBadge(user: User) {
    return user.isActive
      ? ui.badge('Active', 'success')
      : ui.badge('Suspended', 'danger');
  }

  @AdminAction({ label: 'Resend Verification', confirm: true })
  async resendVerification(selectedUsers: User[]) {
    await this.mailService.sendBulkVerification(selectedUsers.map((u) => u.email));
    return { message: `Sent to ${selectedUsers.length} user(s).` };
  }
}
```

---

## CLI Commands

| Command | Description |
|---|---|
| `npx @nestadmin/cli init` | Detect PM & ORM, install packages, and idempotently inject `AdminModule` into `src/app.module.ts` |
| `npx @nestadmin/cli eject [Model]` | Generate `src/admin/resources/<slug>.admin.ts` with Smart Defaults and sync registry |
| `npx @nestadmin/cli sync` | Deterministically rebuild `src/admin/admin.registry.ts` |
| `npx @nestadmin/cli createsuperuser` | Invoke `auth.createSuperUser` against your compiled NestJS `AppModule` |
| `npx @nestadmin/cli doctor` | Validate setup, peer versions, registry sync, and production auth configuration |

---

## Architecture & ADRs

See [docs/architecture.md](./docs/architecture.md) for the system design diagram and ADRs.
