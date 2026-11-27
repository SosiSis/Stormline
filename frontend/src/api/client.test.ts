import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, messageFromBody, request } from './client';

afterEach(() => vi.restoreAllMocks());

const mockFetch = (status: number, body: unknown) =>
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(body), { status }));

describe('messageFromBody', () => {
  it('prefers detail', () => expect(messageFromBody({ detail: 'No route', code: 'x' }, 'fb')).toBe('No route'));
  it('flattens DRF field errors', () =>
    expect(messageFromBody({ load_weight_lb: ['Too big.'] }, 'fb')).toBe('load weight lb: Too big.'));
  it('falls back', () => expect(messageFromBody(null, 'fb')).toBe('fb'));
});

describe('request', () => {
  it('returns parsed JSON', async () => {
    mockFetch(200, { ok: true });
    await expect(request('/api/x')).resolves.toEqual({ ok: true });
  });
  it('throws ApiError with server message and code', async () => {
    mockFetch(422, { detail: 'No drivable route', code: 'no_route' });
    await expect(request('/api/x')).rejects.toMatchObject({ status: 422, code: 'no_route', message: 'No drivable route' });
  });
  it('wraps network failures in a friendly ApiError', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('fail'));
    await expect(request('/api/x')).rejects.toBeInstanceOf(ApiError);
  });
});
