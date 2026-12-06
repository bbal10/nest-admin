import { afterEach, describe, expect, it } from 'vitest';
import type { AdminAdapter, RawResourceSchema } from '../interfaces/adapter.interface';
import { AdminRegistryService } from '../registry/admin-registry.service';

class User {}
class AuditLog {}

function createMockAdapter(schemas: RawResourceSchema[]): AdminAdapter {
  return {
    name: 'mock',
    introspect: () => schemas,
    findMany: async () => ({ items: [], total: 0 }),
    findOne: async () => null,
    findByIds: async () => [],
    searchRelation: async () => [],
    create: async (_slug, payload) => payload,
    update: async (_slug, _id, payload) => payload,
    deleteMany: async () => 0,
  };
}

const sampleSchemas: RawResourceSchema[] = [
  {
    slug: 'users',
    modelName: 'User',
    target: User,
    primaryKey: 'id',
    fields: [
      { name: 'id', label: 'Id', type: 'number', isPrimary: true, isNullable: false, isEditable: false },
      { name: 'email', label: 'Email', type: 'string', isPrimary: false, isNullable: false, isEditable: true },
    ],
  },
  {
    slug: 'audit-logs',
    modelName: 'AuditLog',
    target: AuditLog,
    primaryKey: 'id',
    fields: [
      { name: 'id', label: 'Id', type: 'number', isPrimary: true, isNullable: false, isEditable: false },
    ],
  },
  {
    slug: 'login',
    modelName: 'Login',
    target: 'Login',
    primaryKey: 'id',
    fields: [
      { name: 'id', label: 'Id', type: 'number', isPrimary: true, isNullable: false, isEditable: false },
    ],
  },
];

describe('AdminRegistryService', () => {
  const originalEnv = process.env.NODE_ENV;

  afterEach(() => {
    process.env.NODE_ENV = originalEnv;
  });

  it('auto-discovers resources, skips reserved slugs, and respects excludeResources', async () => {
    process.env.NODE_ENV = 'development';
    const adapter = createMockAdapter(sampleSchemas);
    const registry = new AdminRegistryService(
      {
        adapter,
        autoDiscoverAll: true,
        excludeResources: [AuditLog],
      },
      adapter,
    );

    await registry.onModuleInit();

    expect(registry.isInitialized()).toBe(true);
    expect(registry.getAll().map((r) => r.slug)).toEqual(['users']);
    expect(registry.has('login')).toBe(false);
    expect(registry.has('audit-logs')).toBe(false);
  });

  it('enforces fail-safe production guard when neither guards nor auth is configured', async () => {
    process.env.NODE_ENV = 'production';
    const adapter = createMockAdapter(sampleSchemas);
    const registry = new AdminRegistryService({ adapter }, adapter);

    await expect(registry.onModuleInit()).rejects.toThrow(
      /Fail-Safe Production Guard/,
    );
  });

  it('allows production boot when allowUnauthenticatedInProduction is true', async () => {
    process.env.NODE_ENV = 'production';
    const adapter = createMockAdapter(sampleSchemas);
    const registry = new AdminRegistryService(
      { adapter, allowUnauthenticatedInProduction: true },
      adapter,
    );

    await registry.onModuleInit();
    expect(registry.isInitialized()).toBe(true);
  });
});
