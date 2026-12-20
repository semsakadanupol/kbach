import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  setDynamicToken,
  getDynamicToken,
  deleteDynamicToken,
  subscribeDynamicTokens,
  getDynamicTokensVersion,
  _resetForTests,
} from './dynamicTokens';

describe('dynamicTokens', () => {
  beforeEach(() => {
    _resetForTests();
  });

  it('notifies subscribers on set', () => {
    const listener = vi.fn();
    subscribeDynamicTokens(listener);
    setDynamicToken('sidebar-width', '240px');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('notifies subscribers on delete, but only when the token actually existed', () => {
    const listener = vi.fn();
    subscribeDynamicTokens(listener);
    deleteDynamicToken('never-set');
    expect(listener).not.toHaveBeenCalled();

    setDynamicToken('sidebar-width', '240px');
    listener.mockClear();
    deleteDynamicToken('sidebar-width');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(getDynamicToken('sidebar-width')).toBeUndefined();
  });

  it('unsubscribe stops further notifications', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeDynamicTokens(listener);
    unsubscribe();
    setDynamicToken('sidebar-width', '240px');
    expect(listener).not.toHaveBeenCalled();
  });

  it('increments the version on every set/delete, for a single useSyncExternalStore snapshot to watch', () => {
    const v0 = getDynamicTokensVersion();
    setDynamicToken('sidebar-width', '240px');
    const v1 = getDynamicTokensVersion();
    expect(v1).not.toBe(v0);
    deleteDynamicToken('sidebar-width');
    expect(getDynamicTokensVersion()).not.toBe(v1);
  });
});
