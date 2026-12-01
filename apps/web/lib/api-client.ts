import { publicEnv } from '@/lib/env';

export class ApiClientError extends Error {
  readonly statusCode: number;
  readonly code?: string;
  readonly details?: string[];

  constructor(message: string, statusCode: number, details?: string[], code?: string) {
    super(message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function readCookie(name: string): string | null {
  if (typeof document === 'undefined') {
    return null;
  }

  const encodedName = `${encodeURIComponent(name)}=`;
  const parts = document.cookie.split(';');

  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(encodedName)) {
      return decodeURIComponent(trimmed.slice(encodedName.length));
    }
  }

  return null;
}

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  accessToken?: string | null;
  csrfToken?: string | null;
}

export async function apiRequest<TData>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<TData> {
  const headers = new Headers(options.headers);
  headers.set('Accept', 'application/json');

  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  if (options.body !== undefined && !isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (options.accessToken) {
    headers.set('Authorization', `Bearer ${options.accessToken}`);
  }

  const csrfFromCookie = readCookie('scenovix_csrf_token');
  const effectiveCsrf = options.csrfToken ?? csrfFromCookie;
  if (effectiveCsrf && !headers.has('X-CSRF-Token')) {
    headers.set('X-CSRF-Token', effectiveCsrf);
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const response = await fetch(`${publicEnv.NEXT_PUBLIC_API_URL}${normalizedPath}`, {
    ...options,
    headers,
    credentials: 'include',
    body:
      options.body === undefined
        ? undefined
        : isFormData
          ? (options.body as FormData)
          : JSON.stringify(options.body),
  });

  const payload = (await response.json().catch(() => null)) as {
    success?: boolean;
    data?: TData;
    error?: string;
    message?: string | string[];
  } | null;

  if (!response.ok) {
    const rawMessage = payload?.message;
    const message = Array.isArray(rawMessage)
      ? (rawMessage[0] ?? 'Request failed.')
      : (rawMessage ?? `Request failed with status ${response.status}`);
    const details = Array.isArray(rawMessage) ? rawMessage : undefined;
    throw new ApiClientError(message, response.status, details, payload?.error);
  }

  if (payload && 'data' in payload && payload.data !== undefined) {
    return payload.data;
  }

  return payload as unknown as TData;
}
