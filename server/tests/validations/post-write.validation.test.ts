import { describe, expect, it } from 'vitest';
import { postUpdateSchema, postWriteSchema } from '../../src/validations/resource.validation';

describe('post write validation', () => {
  it('accepts long descriptions when creating a post', () => {
    const result = postWriteSchema.safeParse({
      title: 'Rental listing',
      description: 'Mô tả chi tiết '.repeat(2_000),
      postType: 'FIND_ROOM',
    });

    expect(result.success).toBe(true);
  });

  it('accepts long descriptions when updating a post', () => {
    const result = postUpdateSchema.safeParse({
      description: 'Mô tả chi tiết '.repeat(2_000),
    });

    expect(result.success).toBe(true);
  });
});
