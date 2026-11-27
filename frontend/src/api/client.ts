const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? '';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** DRF returns {detail, code} for domain errors and {field: [messages]} for validation errors. */
export function messageFromBody(body: unknown, fallback: string): string {
  if (body && typeof body === 'object') {
    const rec = body as Record<string, unknown>;
    if (typeof rec.detail === 'string') return rec.detail;
    const parts = Object.entries(rec).flatMap(([field, value]) => {
      const text = Array.isArray(value) ? value.join(' ') : typeof value === 'string' ? value : '';
      return text ? [`${field.replace(/_/g, ' ')}: ${text}`] : [];
    });
    if (parts.length) return parts.join(' ');
  }
  return fallback;
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init.headers },
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.');
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const code = body && typeof body === 'object' ? (body as { code?: string }).code : undefined;
    throw new ApiError(response.status, messageFromBody(body, `Request failed (${response.status}).`), code);
  }
  return body as T;
}
