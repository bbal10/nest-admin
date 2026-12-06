import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminModule } from '@nestadmin/core';
import { TypeOrmAdapter } from '@nestadmin/typeorm';
import { Organization, User } from './entities';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'sqljs',
      entities: [Organization, User],
      synchronize: true,
    }),
    AdminModule.forRoot({
      title: 'Fastify Admin',
      adapter: TypeOrmAdapter.create(),
      autoDiscoverAll: true,
      auth: {
        cookieSecret: 'super-secret-cookie-key-at-least-32-chars-long',
        authenticate: async (email, password) => {
          if (email === 'admin@example.com' && password === 'secret123') {
            return { id: 1, email, name: 'Admin', role: 'superadmin' };
          }
          return null;
        },
      },
    }),
  ],
})
export class AppModule {}
