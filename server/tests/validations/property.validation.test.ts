import { describe, expect, it } from 'vitest';
import { propertySchema, propertyUpdateSchema } from '../../src/validations/resource.validation';

const validProperty = {
  name: 'Cơ sở mẫu',
  address: '12 đường Nguyễn Trãi',
  province: 'Thành phố Hồ Chí Minh',
  district: '',
  ward: 'Phường Bến Thành',
};

describe('property validation', () => {
  it('accepts an empty legacy district when creating a property', () => {
    expect(propertySchema.safeParse(validProperty).success).toBe(true);
  });

  it('accepts an empty legacy district when updating a property', () => {
    expect(propertyUpdateSchema.safeParse(validProperty).success).toBe(true);
  });

  it('continues to reject missing required address fields', () => {
    const result = propertyUpdateSchema.safeParse({
      ...validProperty,
      ward: '',
    });

    expect(result.success).toBe(false);
  });
});