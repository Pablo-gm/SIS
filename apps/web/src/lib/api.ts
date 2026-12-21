import type { ApiError } from '@sis/shared';
import { getSession, refreshSession } from './session';

export class ApiRequestError extends Error {
  constructor(
    public readonly status: number,
    public readonly body: Partial<ApiError> & { code?: string },
  ) {
    super(body.message ?? `Request failed (${status})`);
  }
}

const NO_REFRESH = ['/auth/login', '/auth/refresh', '/auth/logout'];

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | undefined>;
}

export async function api<T>(path: string, options: RequestOptions = {}, retry = true): Promise<T> {
  const url = new URL(`/api${path}`, window.location.origin);
  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined && value !== '') url.searchParams.set(key, String(value));
  }

  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  const token = getSession()?.accessToken;
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(url, {
    method: options.method ?? 'GET',
    credentials: 'same-origin',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (res.status === 401 && retry && !NO_REFRESH.includes(path)) {
    // A failed refresh clears the session itself, which sends every tab to the login page.
    if (await refreshSession()) return api<T>(path, options, false);
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as ApiRequestError['body'];
    throw new ApiRequestError(res.status, body);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'Something went wrong';
}
