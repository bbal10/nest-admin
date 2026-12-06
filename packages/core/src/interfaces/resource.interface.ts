import type { BaseAdmin } from '../base-admin';
import type { FieldSchema, RawResourceSchema } from './adapter.interface';
import type { AdminUser } from './options.interface';

export interface AdminRequestContext {
  user?: AdminUser;
  headers: Record<string, string | string[] | undefined>;
}

export interface ActionResult {
  message: string;
  variant?: 'success' | 'warning' | 'danger';
}

export interface ResolvedDisplayColumn {
  name: string;
  label: string;
  render: (record: Record<string, unknown>) => unknown;
}

export interface ResolvedAction {
  name: string;
  label: string;
  confirm?: boolean | string;
  variant: 'default' | 'danger';
  execute: (
    records: Record<string, unknown>[],
    ctx: AdminRequestContext,
  ) => Promise<ActionResult | void> | ActionResult | void;
}

export interface ResolvedResource {
  slug: string;
  modelName: string;
  label: string;
  group: string;
  icon?: string;
  target: Function | string;
  primaryKey: string;
  /** Semua field non-excluded yang berasal dari ORM introspection terbaru */
  fields: FieldSchema[];
  /** Field yang diizinkan untuk mutasi (isEditable && !excluded && !readonly) */
  editableFields: FieldSchema[];
  listDisplay: string[];
  listFilter: string[];
  searchFields: string[];
  excludeFields: string[];
  readonlyFields: string[];
  perPage: number;
  defaultSort?: { field: string; order: 'ASC' | 'DESC' };
  /** Instance provider NestJS hasil eject (jika ada) */
  adminInstance?: BaseAdmin<any>;
  /** Kolom virtual dari dekorator @AdminDisplay */
  displayColumns: Map<string, ResolvedDisplayColumn>;
  /** Bulk action kustom dari dekorator @AdminAction */
  actions: Map<string, ResolvedAction>;
  raw: RawResourceSchema;
}
