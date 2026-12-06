# @nestadmin/core

**Zero-Config + Progressive Eject** native admin panel core for **NestJS** (v10, v11 & v12).

- **Zero-Config Instant Start:** Auto-discovers ORM entities at `/admin` with automatic sensitive-field masking, smart default columns, search, sort, filters, pagination, and full CRUD.
- **Progressive Eject:** Customize only the resources you need via `@Admin(Model)` + `extends BaseAdmin<T>` with full NestJS Dependency Injection, `@AdminDisplay` virtual columns, `@AdminAction` bulk actions, and lifecycle hooks.
- **SSR + HTMX + Alpine.js + Tailwind CSS v4:** Zero runtime bundler, pre-compiled isolated assets (< 45 KB gzipped), dual CJS + ESM output.
- **Express & Fastify Parity:** Works identically on Express and Fastify without requiring `cookie-parser`, `@fastify/cookie`, `@fastify/formbody`, or `serve-static`.
- **Production Security Built-In:** Mass assignment whitelist sanitizer, explicit HTML escaping + `SafeHtml` (`ui.*`), AES-256-GCM encrypted session cookies, Signed Double-Submit CSRF, login rate limiter, security headers, and Fail-Safe Production Guard.

## Installation

```bash
pnpm add @nestadmin/core @nestadmin/typeorm
```

## Quickstart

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

Start your NestJS server and open `http://localhost:3000/admin`.

## Progressive Eject Example

```ts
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

## Documentation

Full documentation, architecture ADRs, and production checklist: https://github.com/bbal10/nest-admin

## License

MIT
