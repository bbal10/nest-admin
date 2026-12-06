# @nestadmin/typeorm

Official **TypeORM** adapter for [`@nestadmin/core`](https://www.npmjs.com/package/@nestadmin/core).

## Features

- **Zero-Config DI Factory (`TypeOrmAdapter.create()`):** Automatically injects TypeORM `DataSource` from your NestJS DI container.
- **Auto-Introspection:** Reads `DataSource.entityMetadatas` including columns, enums, nullable/unique flags, auto-managed timestamps, and `ManyToOne` / `OneToOne` owning relations.
- **Anti N+1 Queries:** Eager-joins owning relations in `findMany()` and provides `findByIds()` for custom `@AdminAction` bulk operations.
- **Relation Combobox Search:** Built-in `searchRelation()` endpoint backing async searchable selects.

## Installation

```bash
pnpm add @nestadmin/core @nestadmin/typeorm
```

## Usage

```ts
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

For multiple TypeORM connections, pass your custom `DataSource` token:

```ts
AdminModule.forRoot({
  adapter: TypeOrmAdapter.create(getDataSourceToken('secondary')),
});
```

## Documentation

https://github.com/bbal10/nest-admin

## License

MIT
