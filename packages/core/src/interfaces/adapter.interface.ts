import type { InjectionToken, OptionalFactoryDependency } from '@nestjs/common';

export type FieldType =
  | 'string'
  | 'text'
  | 'number'
  | 'boolean'
  | 'date'
  | 'datetime'
  | 'enum'
  | 'json'
  | 'relation';

export interface FieldRelationSchema {
  targetSlug: string;
  foreignKey: string;
  displayField: string;
  cardinality: 'many-to-one' | 'one-to-one';
}

export interface FieldSchema {
  name: string;
  label: string;
  type: FieldType;
  isPrimary: boolean;
  isNullable: boolean;
  isEditable: boolean;
  isUnique?: boolean;
  enumValues?: string[];
  relation?: FieldRelationSchema;
}

export interface RawResourceSchema {
  slug: string;
  modelName: string;
  target: Function | string;
  primaryKey: string;
  fields: FieldSchema[];
}

export interface ListQueryOptions {
  page: number;
  perPage: number;
  search?: string;
  searchFields?: string[];
  sortBy?: string;
  sortOrder?: 'ASC' | 'DESC';
  filters?: Record<string, unknown>;
}

export interface AdminAdapter {
  readonly name: string;
  introspect(): Promise<RawResourceSchema[]> | RawResourceSchema[];
  findMany(
    slug: string,
    query: ListQueryOptions,
  ): Promise<{ items: Record<string, unknown>[]; total: number }>;
  findOne(
    slug: string,
    id: string | number,
  ): Promise<Record<string, unknown> | null>;
  findByIds(
    slug: string,
    ids: (string | number)[],
  ): Promise<Record<string, unknown>[]>;
  searchRelation(
    targetSlug: string,
    query: string,
    limit?: number,
  ): Promise<{ id: string | number; label: string }[]>;
  create(
    slug: string,
    payload: Record<string, unknown>,
  ): Promise<Record<string, unknown>>;
  update(
    slug: string,
    id: string | number,
    payload: Record<string, unknown>,
  ): Promise<Record<string, unknown>>;
  deleteMany(slug: string, ids: (string | number)[]): Promise<number>;
  validate?(
    slug: string,
    payload: Record<string, unknown>,
    mode: 'create' | 'update',
  ): Promise<Record<string, string[]>>;
}

/**
 * Descriptor DI agar adapter dapat meng-inject dependency NestJS (seperti TypeORM DataSource)
 * tanpa memaksa pengguna memakai AdminModule.forRootAsync().
 */
export interface AdminAdapterProvider {
  readonly __nestAdminAdapterProvider: true;
  readonly inject: (InjectionToken | OptionalFactoryDependency)[];
  readonly useFactory: (...args: any[]) => AdminAdapter | Promise<AdminAdapter>;
}

export type AdminAdapterInput = AdminAdapter | AdminAdapterProvider;

export function isAdapterProvider(
  input: AdminAdapterInput,
): input is AdminAdapterProvider {
  return (
    typeof input === 'object' &&
    input !== null &&
    '__nestAdminAdapterProvider' in input &&
    input.__nestAdminAdapterProvider === true
  );
}
