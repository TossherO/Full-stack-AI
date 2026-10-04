import { describe, it, expect } from 'vitest';
import { operationLabel, nonBlockingLog } from '../../src/ops/infrastructure/observability.js';
describe('ops metrics are finite and cannot block business', () => {
  it('labels exclude private path IDs and query content', () => {
    expect(operationLabel('/api/ai/v1/tasks/private-owner-id')).toBe('ai-task');
    expect(operationLabel('/api/unknown?secret=value')).toBe('other');
    expect(operationLabel('/api/auth/login')).toBe('auth');
  });
  it('a failing logger does not throw', () => {
    expect(() => nonBlockingLog(() => { throw new Error('private logging failure'); }, { status: 200 })).not.toThrow();
  });
});
