import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { Admin, AdminAction, AdminDisplay, BaseAdmin } from '../base-admin';
import { applySmartDefaults } from '../engine/smart-defaults';
import { mergeEjectedAdmin } from '../engine/smart-merge';
import type { RawResourceSchema } from '../interfaces/adapter.interface';
import { isSafeHtml, ui } from '../ui/safe-html';

class User {
  id!: number;
  email!: string;
  name!: string;
  isActive!: boolean;
  passwordHash!: string;
  newColumnFromMigration!: string;
}

@Admin(User)
class UserAdmin extends BaseAdmin<User> {
  override group = 'User Management';
  override listDisplay = ['id', 'email', 'statusBadge'];

  @AdminDisplay({ label: 'Status' })
  statusBadge(user: User) {
    return user.isActive
      ? ui.badge('Active', 'success')
      : ui.badge('Suspended', 'danger');
  }

  @AdminAction({ label: 'Suspend Users', confirm: true, variant: 'danger' })
  async suspend(records: User[]) {
    return {
      message: `Suspended ${records.length} user(s).`,
      variant: 'warning' as const,
    };
  }
}

describe('mergeEjectedAdmin (Smart Merge)', () => {
  const raw: RawResourceSchema = {
    slug: 'users',
    modelName: 'User',
    target: User,
    primaryKey: 'id',
    fields: [
      { name: 'id', label: 'Id', type: 'number', isPrimary: true, isNullable: false, isEditable: false },
      { name: 'email', label: 'Email', type: 'string', isPrimary: false, isNullable: false, isEditable: true },
      { name: 'name', label: 'Name', type: 'string', isPrimary: false, isNullable: false, isEditable: true },
      { name: 'isActive', label: 'Is Active', type: 'boolean', isPrimary: false, isNullable: false, isEditable: true },
      { name: 'passwordHash', label: 'Password Hash', type: 'string', isPrimary: false, isNullable: false, isEditable: true },
      { name: 'newColumnFromMigration', label: 'New Column From Migration', type: 'string', isPrimary: false, isNullable: true, isEditable: true },
    ],
  };

  it('overrides explicit properties while preserving auto-sync fields and inherited defaults', async () => {
    const defaults = applySmartDefaults(raw);
    const merged = mergeEjectedAdmin(defaults, new UserAdmin());

    // Overridden properties
    expect(merged.group).toBe('User Management');
    expect(merged.listDisplay).toEqual(['id', 'email', 'statusBadge']);

    // Inherited Smart Defaults (not overridden in UserAdmin)
    expect(merged.searchFields).toEqual(['email', 'name']);
    expect(merged.excludeFields).toEqual(['passwordHash']);

    // Live Schema Sync: newly added ORM column automatically appears in fields & editableFields
    expect(merged.fields.map((f) => f.name)).toContain('newColumnFromMigration');
    expect(merged.editableFields.map((f) => f.name)).toContain('newColumnFromMigration');

    // @AdminDisplay bound properly
    const statusCol = merged.displayColumns.get('statusBadge');
    expect(statusCol?.label).toBe('Status');
    const rendered = statusCol!.render({ isActive: true });
    expect(isSafeHtml(rendered)).toBe(true);
    expect((rendered as any).html).toContain('Active');

    // @AdminAction bound properly
    const action = merged.actions.get('suspend');
    expect(action?.label).toBe('Suspend Users');
    expect(action?.variant).toBe('danger');
    const res = await action!.execute([{ id: 1 } as any, { id: 2 } as any], {
      headers: {},
    });
    expect(res).toEqual({
      message: 'Suspended 2 user(s).',
      variant: 'warning',
    });
  });
});
