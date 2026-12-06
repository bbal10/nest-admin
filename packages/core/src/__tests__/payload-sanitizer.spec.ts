import { describe, expect, it } from 'vitest';
import { applySmartDefaults } from '../engine/smart-defaults';
import { sanitizeAndCoercePayload } from '../engine/payload-sanitizer';
import type { RawResourceSchema } from '../interfaces/adapter.interface';

class Product {}

describe('sanitizeAndCoercePayload', () => {
  const resource = applySmartDefaults({
    slug: 'products',
    modelName: 'Product',
    target: Product,
    primaryKey: 'id',
    fields: [
      { name: 'id', label: 'Id', type: 'number', isPrimary: true, isNullable: false, isEditable: false },
      { name: 'title', label: 'Title', type: 'string', isPrimary: false, isNullable: false, isEditable: true },
      { name: 'price', label: 'Price', type: 'number', isPrimary: false, isNullable: false, isEditable: true },
      { name: 'isPublished', label: 'Is Published', type: 'boolean', isPrimary: false, isNullable: false, isEditable: true },
      { name: 'status', label: 'Status', type: 'enum', isPrimary: false, isNullable: false, isEditable: true, enumValues: ['draft', 'active'] },
      { name: 'metadata', label: 'Metadata', type: 'json', isPrimary: false, isNullable: true, isEditable: true },
      { name: 'secretKey', label: 'Secret Key', type: 'string', isPrimary: false, isNullable: true, isEditable: true },
    ],
  } satisfies RawResourceSchema);

  it('strips non-editable, primary, sensitive, and unknown fields (mass assignment protection)', () => {
    const result = sanitizeAndCoercePayload(resource, {
      id: 999,
      title: 'Mechanical Keyboard',
      price: '149.99',
      isPublished: 'on',
      status: 'active',
      metadata: '{"switches":"tactile"}',
      secretKey: 'should-be-dropped',
      isAdmin: true,
    });

    expect(result.errors).toEqual({});
    expect(result.payload).toEqual({
      title: 'Mechanical Keyboard',
      price: 149.99,
      isPublished: true,
      status: 'active',
      metadata: { switches: 'tactile' },
    });
  });

  it('treats missing boolean checkbox as false and empty nullable field as null', () => {
    const result = sanitizeAndCoercePayload(resource, {
      title: 'Mouse',
      price: '50',
      status: 'draft',
      metadata: '',
    });

    expect(result.errors).toEqual({});
    expect(result.payload).toEqual({
      title: 'Mouse',
      price: 50,
      isPublished: false,
      status: 'draft',
      metadata: null,
    });
  });

  it('reports validation errors for invalid number, enum, and json values', () => {
    const result = sanitizeAndCoercePayload(resource, {
      title: 'Broken',
      price: 'not-a-number',
      status: 'archived',
      metadata: '{bad json}',
    });

    expect(result.errors.price).toBeDefined();
    expect(result.errors.status).toBeDefined();
    expect(result.errors.metadata).toBeDefined();
  });
});
