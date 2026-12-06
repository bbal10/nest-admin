import 'reflect-metadata';
import {
  ADMIN_ACTION_METADATA,
  ADMIN_DISPLAY_METADATA,
  ADMIN_MODEL_METADATA,
} from './constants';
import type { ActionResult, AdminRequestContext } from './interfaces/resource.interface';

export abstract class BaseAdmin<
  T extends Record<string, any> = Record<string, any>,
> {
  label?: string;
  group?: string;
  icon?: string;
  listDisplay?: (keyof T | string)[];
  listFilter?: (keyof T & string)[];
  searchFields?: (keyof T & string)[];
  excludeFields?: (keyof T & string)[];
  readonlyFields?: (keyof T & string)[];
  perPage?: number;
  defaultSort?: { field: keyof T & string; order: 'ASC' | 'DESC' };

  beforeCreate?(
    payload: Partial<T>,
    ctx: AdminRequestContext,
  ): Promise<Partial<T>> | Partial<T>;
  afterCreate?(record: T, ctx: AdminRequestContext): Promise<void> | void;
  beforeUpdate?(
    id: string | number,
    payload: Partial<T>,
    ctx: AdminRequestContext,
  ): Promise<Partial<T>> | Partial<T>;
  afterUpdate?(record: T, ctx: AdminRequestContext): Promise<void> | void;
  beforeDelete?(
    ids: (string | number)[],
    ctx: AdminRequestContext,
  ): Promise<void> | void;
}

export function Admin(target: Function | string): ClassDecorator {
  return (constructor) => {
    Reflect.defineMetadata(ADMIN_MODEL_METADATA, target, constructor);
  };
}

export interface AdminDisplayOptions {
  label?: string;
}

export function AdminDisplay(
  options: AdminDisplayOptions = {},
): MethodDecorator {
  return (target, propertyKey, descriptor) => {
    Reflect.defineMetadata(
      ADMIN_DISPLAY_METADATA,
      { label: options.label, propertyKey: String(propertyKey) },
      descriptor.value ?? target,
    );
  };
}

export interface AdminActionOptions {
  label: string;
  confirm?: boolean | string;
  variant?: 'default' | 'danger';
}

export function AdminAction(options: AdminActionOptions): MethodDecorator {
  return (target, propertyKey, descriptor) => {
    Reflect.defineMetadata(
      ADMIN_ACTION_METADATA,
      { ...options, propertyKey: String(propertyKey) },
      descriptor.value ?? target,
    );
  };
}

export type AdminActionHandler<T = Record<string, unknown>> = (
  records: T[],
  ctx: AdminRequestContext,
) => Promise<ActionResult | void> | ActionResult | void;
