import { describe, expect, it } from 'vitest';
import { sharedValidator } from '../../server/src/agent/genie.ts';

const total = (type: 'number' | 'string') => ({ type: 'object' as const, properties: { total: { type } }, required: ['total'] });

describe('shared schema checks', () => {
  it('compiles a schema once and still checks every result', () => {
    const check = sharedValidator.getValidator(total('number'));
    expect(sharedValidator.getValidator(total('number'))).toBe(check);
    expect(check({ total: 5 }).valid).toBe(true);
    expect(check({ total: 'five' }).valid).toBe(false);
    expect(check({}).valid).toBe(false);
    expect(check({ total: 6 }).valid).toBe(true);
  });
  it('keeps different schemas apart', () => expect(sharedValidator.getValidator(total('string'))({ total: 'five' }).valid).toBe(true));
});
