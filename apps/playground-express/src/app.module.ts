import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminModule } from '@nestadmin/core';
import { TypeOrmAdapter } from '@nestadmin/typeorm';
import { MailService, UserAdmin } from './admin/user.admin';
import { Organization, User } from './entities';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'sqljs',
      entities: [Organization, User],
      synchronize: true,
    }),
    AdminModule.forRoot({
      title: 'Playground Admin',
      adapter: TypeOrmAdapter.create(),
      autoDiscoverAll: true,
    }),
  ],
  providers: [MailService, UserAdmin],
})
export class AppModule {}
