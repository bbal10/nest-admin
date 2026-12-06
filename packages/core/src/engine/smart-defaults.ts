import {
  DEFAULT_PER_PAGE,
  SEARCHABLE_FIELD_PATTERN,
  SENSITIVE_FIELD_PATTERN,
} from '../constants';
import type { FieldSchema, RawResourceSchema } from '../interfaces/adapter.interface';
import type { ResolvedResource } from '../interfaces/resource.interface';

const MAX_DEFAULT_LIST_COLUMNS = 6;

export function isSensitiveField(fieldName: string): boolean {
  return SENSITIVE_FIELD_PATTERN.test(fieldName);
}

export function humanizeLabel(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\w/, (c) => c.toUpperCase());
}

function getColumnPriority(field: FieldSchema): number {
  if (field.isPrimary) return 0;
  if (field.type === 'string' && SEARCHABLE_FIELD_PATTERN.test(field.name)) {
    return 1;
  }
  if (
    field.type === 'boolean' ||
    field.type === 'enum' ||
    /status|state|role|type/i.test(field.name)
  ) {
    return 2;
  }
  if (/^created_?at$/i.test(field.name)) return 3;
  if (field.type === 'relation') return 4;
  if (field.type === 'string' || field.type === 'number') return 5;
  if (field.type === 'date' || field.type === 'datetime') return 6;
  return 7;
}

/**
 * Fungsi murni untuk membentuk ResolvedResource awal dari metadata ORM (Zero-Config).
 */
export function applySmartDefaults(raw: RawResourceSchema): ResolvedResource {
  const excludeFields: string[] = [];
  const visibleFields: FieldSchema[] = [];

  for (const field of raw.fields) {
    if (isSensitiveField(field.name)) {
      excludeFields.push(field.name);
    } else {
      visibleFields.push(field);
    }
  }

  const readonlyFields = visibleFields
    .filter((f) => !f.isEditable || f.isPrimary)
    .map((f) => f.name);

  const readonlySet = new Set(readonlyFields);
  const editableFields = visibleFields.filter(
    (f) => f.isEditable && !readonlySet.has(f.name),
  );

  // Pilih maks 6 kolom non-sensitif dengan urutan prioritas yang tetap stabil
  const prioritized = [...visibleFields]
    .map((field, index) => ({
      field,
      index,
      priority: getColumnPriority(field),
    }))
    .sort((a, b) => a.priority - b.priority || a.index - b.index)
    .slice(0, MAX_DEFAULT_LIST_COLUMNS)
    .map((entry) => entry.field.name);

  const searchFields = visibleFields
    .filter(
      (f) =>
        (f.type === 'string' || f.type === 'text') &&
        SEARCHABLE_FIELD_PATTERN.test(f.name),
    )
    .map((f) => f.name);

  const listFilter = visibleFields
    .filter(
      (f) =>
        f.type === 'boolean' ||
        f.type === 'enum' ||
        f.type === 'relation',
    )
    .slice(0, 4)
    .map((f) => f.name);

  const createdAtField = visibleFields.find((f) =>
    /^created_?at$/i.test(f.name),
  );

  return {
    slug: raw.slug,
    modelName: raw.modelName,
    label: humanizeLabel(raw.modelName),
    group: 'Resources',
    target: raw.target,
    primaryKey: raw.primaryKey,
    fields: visibleFields,
    editableFields,
    listDisplay: prioritized,
    listFilter,
    searchFields,
    excludeFields,
    readonlyFields,
    perPage: DEFAULT_PER_PAGE,
    defaultSort: createdAtField
      ? { field: createdAtField.name, order: 'DESC' }
      : { field: raw.primaryKey, order: 'DESC' },
    displayColumns: new Map(),
    actions: new Map(),
    raw,
  };
}
