import type { FieldSchema } from '../interfaces/adapter.interface';
import type { ResolvedResource } from '../interfaces/resource.interface';

export interface SanitizeResult {
  payload: Record<string, unknown>;
  errors: Record<string, string[]>;
}

function coerceFieldValue(
  field: FieldSchema,
  rawValue: unknown,
): { ok: true; value: unknown } | { ok: false; error: string } {
  if (rawValue === undefined) {
    return { ok: true, value: undefined };
  }

  if (rawValue === null || rawValue === '') {
    if (field.type === 'boolean') {
      return { ok: true, value: false };
    }
    if (field.isNullable) {
      return { ok: true, value: null };
    }
    if (field.type === 'string' || field.type === 'text') {
      return { ok: true, value: '' };
    }
    return { ok: false, error: `${field.label} wajib diisi.` };
  }

  switch (field.type) {
    case 'string':
    case 'text':
      return { ok: true, value: String(rawValue) };

    case 'number': {
      const num = typeof rawValue === 'number' ? rawValue : Number(rawValue);
      if (Number.isNaN(num) || !Number.isFinite(num)) {
        return { ok: false, error: `${field.label} harus berupa angka valid.` };
      }
      return { ok: true, value: num };
    }

    case 'boolean': {
      if (typeof rawValue === 'boolean') {
        return { ok: true, value: rawValue };
      }
      const normalized = String(rawValue).toLowerCase().trim();
      if (['true', '1', 'on', 'yes'].includes(normalized)) {
        return { ok: true, value: true };
      }
      if (['false', '0', 'off', 'no'].includes(normalized)) {
        return { ok: true, value: false };
      }
      return { ok: false, error: `${field.label} harus berupa nilai boolean.` };
    }

    case 'date':
    case 'datetime': {
      if (rawValue instanceof Date) {
        return Number.isNaN(rawValue.getTime())
          ? { ok: false, error: `${field.label} bukan tanggal valid.` }
          : { ok: true, value: rawValue };
      }
      const parsed = new Date(String(rawValue));
      if (Number.isNaN(parsed.getTime())) {
        return { ok: false, error: `${field.label} bukan tanggal valid.` };
      }
      return { ok: true, value: parsed };
    }

    case 'enum': {
      const str = String(rawValue);
      if (field.enumValues && !field.enumValues.includes(str)) {
        return {
          ok: false,
          error: `${field.label} harus salah satu dari: ${field.enumValues.join(', ')}.`,
        };
      }
      return { ok: true, value: str };
    }

    case 'json': {
      if (typeof rawValue === 'object') {
        return { ok: true, value: rawValue };
      }
      try {
        return { ok: true, value: JSON.parse(String(rawValue)) };
      } catch {
        return { ok: false, error: `${field.label} harus berupa JSON valid.` };
      }
    }

    case 'relation': {
      // Nilai foreign key bisa berupa string (UUID) atau number
      if (typeof rawValue === 'number' || typeof rawValue === 'string') {
        return { ok: true, value: rawValue };
      }
      return { ok: false, error: `${field.label} tidak valid.` };
    }

    default:
      return { ok: true, value: rawValue };
  }
}

/**
 * Mass Assignment Protection + Schema-Aware Coercion.
 * Hanya field yang ada pada `resource.editableFields` yang diloloskan.
 * Checkbox HTML yang tidak dicentang (absent) untuk field boolean di-set `false` pada mode form submit.
 */
export function sanitizeAndCoercePayload(
  resource: ResolvedResource,
  body: Record<string, unknown>,
  options: { treatMissingBooleanAsFalse?: boolean } = {},
): SanitizeResult {
  const payload: Record<string, unknown> = {};
  const errors: Record<string, string[]> = {};
  const treatMissingBooleanAsFalse = options.treatMissingBooleanAsFalse ?? true;

  for (const field of resource.editableFields) {
    const hasKey = Object.prototype.hasOwnProperty.call(body, field.name);

    if (!hasKey) {
      if (field.type === 'boolean' && treatMissingBooleanAsFalse) {
        payload[field.name] = false;
      }
      continue;
    }

    const coerced = coerceFieldValue(field, body[field.name]);
    if (coerced.ok) {
      if (coerced.value !== undefined) {
        payload[field.name] = coerced.value;
      }
    } else {
      errors[field.name] = [coerced.error];
    }
  }

  return { payload, errors };
}
