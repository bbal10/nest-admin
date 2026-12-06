import 'reflect-metadata';
import type { BaseAdmin } from '../base-admin';
import { ADMIN_ACTION_METADATA, ADMIN_DISPLAY_METADATA } from '../constants';
import type {
  ResolvedAction,
  ResolvedDisplayColumn,
  ResolvedResource,
} from '../interfaces/resource.interface';
import { humanizeLabel } from './smart-defaults';

interface DisplayMetadata {
  label?: string;
  propertyKey: string;
}

interface ActionMetadata {
  label: string;
  confirm?: boolean | string;
  variant?: 'default' | 'danger';
  propertyKey: string;
}

function collectDecoratedMethods(instance: BaseAdmin<any>): {
  displayColumns: Map<string, ResolvedDisplayColumn>;
  actions: Map<string, ResolvedAction>;
} {
  const displayColumns = new Map<string, ResolvedDisplayColumn>();
  const actions = new Map<string, ResolvedAction>();

  let proto = Object.getPrototypeOf(instance);
  while (proto && proto !== Object.prototype) {
    for (const propName of Object.getOwnPropertyNames(proto)) {
      if (propName === 'constructor') continue;
      const descriptor = Object.getOwnPropertyDescriptor(proto, propName);
      const fn = descriptor?.value;
      if (typeof fn !== 'function') continue;

      const displayMeta = Reflect.getMetadata(
        ADMIN_DISPLAY_METADATA,
        fn,
      ) as DisplayMetadata | undefined;
      if (displayMeta && !displayColumns.has(propName)) {
        displayColumns.set(propName, {
          name: propName,
          label: displayMeta.label ?? humanizeLabel(propName),
          render: fn.bind(instance),
        });
      }

      const actionMeta = Reflect.getMetadata(
        ADMIN_ACTION_METADATA,
        fn,
      ) as ActionMetadata | undefined;
      if (actionMeta && !actions.has(propName)) {
        actions.set(propName, {
          name: propName,
          label: actionMeta.label,
          confirm: actionMeta.confirm,
          variant: actionMeta.variant ?? 'default',
          execute: fn.bind(instance),
        });
      }
    }
    proto = Object.getPrototypeOf(proto);
  }

  return { displayColumns, actions };
}

/**
 * Partial Override (Smart Merge):
 * Properti eksplisit pada class *Admin menimpa Smart Defaults,
 * sementara properti yang dibiarkan undefined tetap mewarisi hasil auto-introspection ORM.
 * Daftar `fields` selalu disinkronkan dari `defaults.raw.fields` (Live Schema Sync).
 */
export function mergeEjectedAdmin(
  defaults: ResolvedResource,
  adminInstance: BaseAdmin<any>,
): ResolvedResource {
  const { displayColumns, actions } = collectDecoratedMethods(adminInstance);

  const excludeFields = adminInstance.excludeFields
    ? [...adminInstance.excludeFields]
    : [...defaults.excludeFields];
  const excludeSet = new Set(excludeFields);

  const visibleFields = defaults.raw.fields.filter(
    (f) => !excludeSet.has(f.name),
  );

  const readonlyFields = adminInstance.readonlyFields
    ? [...adminInstance.readonlyFields]
    : visibleFields
        .filter((f) => !f.isEditable || f.isPrimary)
        .map((f) => f.name);
  const readonlySet = new Set(readonlyFields);

  const editableFields = visibleFields.filter(
    (f) => f.isEditable && !readonlySet.has(f.name),
  );

  const listDisplay = adminInstance.listDisplay
    ? adminInstance.listDisplay.map(String)
    : defaults.listDisplay.filter((col) => !excludeSet.has(col));

  const listFilter = adminInstance.listFilter
    ? [...adminInstance.listFilter]
    : defaults.listFilter.filter((col) => !excludeSet.has(col));

  const searchFields = adminInstance.searchFields
    ? [...adminInstance.searchFields]
    : defaults.searchFields.filter((col) => !excludeSet.has(col));

  return {
    ...defaults,
    label: adminInstance.label ?? defaults.label,
    group: adminInstance.group ?? defaults.group,
    icon: adminInstance.icon ?? defaults.icon,
    fields: visibleFields,
    editableFields,
    listDisplay,
    listFilter,
    searchFields,
    excludeFields,
    readonlyFields,
    perPage: adminInstance.perPage ?? defaults.perPage,
    defaultSort: adminInstance.defaultSort ?? defaults.defaultSort,
    adminInstance,
    displayColumns,
    actions,
  };
}
