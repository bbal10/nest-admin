import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  Column,
  CreateDateColumn,
  DataSource,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { applySmartDefaults } from '@nestadmin/core';
import { TypeOrmAdapter } from '../typeorm.adapter';

@Entity('organizations')
class Organization {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'varchar' })
  name!: string;
}

@Entity('users')
class User {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'varchar', unique: true })
  email!: string;

  @Column({ type: 'varchar' })
  name!: string;

  @Column({ type: 'varchar' })
  passwordHash!: string;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ type: 'int', nullable: true })
  organizationId!: number | null;

  @ManyToOne(() => Organization, { nullable: true })
  @JoinColumn({ name: 'organizationId' })
  organization?: Organization | null;

  @CreateDateColumn()
  createdAt!: Date;
}

describe('TypeOrmAdapter (sql.js integration)', () => {
  let dataSource: DataSource;
  let adapter: TypeOrmAdapter;

  beforeAll(async () => {
    dataSource = new DataSource({
      type: 'sqljs',
      entities: [Organization, User],
      synchronize: true,
    });
    await dataSource.initialize();
    adapter = new TypeOrmAdapter(dataSource);
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) {
      await dataSource.destroy();
    }
  });

  it('introspects entities, relations, and works with applySmartDefaults', () => {
    const schemas = adapter.introspect();
    const userSchema = schemas.find((s) => s.slug === 'users');
    expect(userSchema).toBeDefined();

    const orgRelField = userSchema!.fields.find((f) => f.name === 'organizationId');
    expect(orgRelField?.type).toBe('relation');
    expect(orgRelField?.relation?.targetSlug).toBe('organizations');
    expect(orgRelField?.relation?.displayField).toBe('name');

    const resolved = applySmartDefaults(userSchema!);
    expect(resolved.excludeFields).toContain('passwordHash');
    expect(resolved.searchFields).toEqual(['email', 'name']);
  });

  it('performs create, findMany (search + relation eager join), findByIds, update, and deleteMany', async () => {
    const org = await adapter.create('organizations', { name: 'Acme Corp' });
    const u1 = await adapter.create('users', {
      email: 'alice@acme.com',
      name: 'Alice',
      passwordHash: 'secret',
      isActive: true,
      organizationId: org.id,
    });
    const u2 = await adapter.create('users', {
      email: 'bob@acme.com',
      name: 'Bob',
      passwordHash: 'secret2',
      isActive: false,
      organizationId: null,
    });

    const list = await adapter.findMany('users', {
      page: 1,
      perPage: 10,
      search: 'alice',
      searchFields: ['email', 'name'],
    });
    expect(list.total).toBe(1);
    expect(list.items[0].email).toBe('alice@acme.com');
    expect((list.items[0].organization as any)?.name).toBe('Acme Corp');

    const byIds = await adapter.findByIds('users', [u1.id as number, u2.id as number]);
    expect(byIds).toHaveLength(2);

    const relOptions = await adapter.searchRelation('organizations', 'acme');
    expect(relOptions).toEqual([{ id: org.id, label: 'Acme Corp' }]);

    const updated = await adapter.update('users', u2.id as number, { isActive: true });
    expect(updated.isActive).toBe(true);

    const deletedCount = await adapter.deleteMany('users', [u1.id as number, u2.id as number]);
    expect(deletedCount).toBe(2);
  });
});
