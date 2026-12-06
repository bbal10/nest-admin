import { describe, expect, it } from 'vitest';
import { applySmartDefaults, isSensitiveField } from '../engine/smart-defaults';
import type { RawResourceSchema } from '../interfaces/adapter.interface';

class User {}

describe('applySmartDefaults', () => {
  const sampleRaw: RawResourceSchema = {
    slug: 'users',
    modelName: 'User',
    target: User,
    primaryKey: 'id',
    fields: [
      { name: 'id', label: 'Id', type: 'number', isPrimary: true, isNullable: false, isEditable: false },
      { name: 'email', label: 'Email', type: 'string', isPrimary: false, isNullable: false, isEditable: true, isUnique: true },
      { name: 'name', label: 'Name', type: 'string', isPrimary: false, isNullable: true, isEditable: true },
      { name: 'passwordHash', label: 'Password Hash', type: 'string', isPrimary: false, isNullable: false, isEditable: true },
      { name: 'apiSecretToken', label: 'Api Secret Token', type: 'string', isPrimary: false, isNullable: true, isEditable: true },
      { name: 'role', label: 'Role', type: 'enum', isPrimary: false, isNullable: false, isEditable: true, enumValues: ['admin', 'user'] },
      { name: 'isActive', label: 'Is Active', type: 'boolean', isPrimary: false, isNullable: false, isEditable: true },
      { name: 'bio', label: 'Bio', type: 'text', isPrimary: false, isNullable: true, isEditable: true },
      { name: 'age', label: 'Age', type: 'number', isPrimary: false, isNullable: true, isEditable: true },
      { name: 'createdAt', label: 'Created At', type: 'datetime', isPrimary: false, isNullable: false, isEditable: false },
    ],
  };

  it('masks sensitive fields from visible fields, editableFields, and listDisplay', () => {
    expect(isSensitiveField('passwordHash')).toBe(true);
    expect(isSensitiveField('apiSecretToken')).toBe(true);
    expect(isSensitiveField('email')).toBe(false);

    const resolved = applySmartDefaults(sampleRaw);
    expect(resolved.excludeFields).toEqual(['passwordHash', 'apiSecretToken']);
    expect(resolved.fields.map((f) => f.name)).not.toContain('passwordHash');
    expect(resolved.editableFields.map((f) => f.name)).not.toContain('passwordHash');
    expect(resolved.listDisplay).not.toContain('passwordHash');
  });

  it('selects at most 6 prioritized columns for listDisplay', () => {
    const resolved = applySmartDefaults(sampleRaw);
    expect(resolved.listDisplay).toHaveLength(6);
    expect(resolved.listDisplay[0]).toBe('id');
    expect(resolved.listDisplay).toContain('email');
    expect(resolved.listDisplay).toContain('name');
    expect(resolved.listDisplay).toContain('role');
    expect(resolved.listDisplay).toContain('isActive');
    expect(resolved.listDisplay).toContain('createdAt');
  });

  it('auto-populates searchFields and readonlyFields', () => {
    const resolved = applySmartDefaults(sampleRaw);
    expect(resolved.searchFields).toEqual(['email', 'name']);
    expect(resolved.readonlyFields).toEqual(['id', 'createdAt']);
    expect(resolved.defaultSort).toEqual({ field: 'createdAt', order: 'DESC' });
  });
});
