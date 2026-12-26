let accessTokenMemory: string | null = null;
let refreshPromise: Promise<string | null> | null = null;

export function setAccessToken(token: string | null): void {
  accessTokenMemory = token;
}

export function getAccessToken(): string | null {
  return accessTokenMemory;
}

export async function refreshAccessToken(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'X-Client': 'HadiriClient',
      },
    })
      .then(async (res) => {
        if (!res.ok) {
          accessTokenMemory = null;
          return null;
        }
        const data = (await res.json()) as { accessToken?: string };
        accessTokenMemory = data.accessToken || null;
        return accessTokenMemory;
      })
      .catch(() => null)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export interface ApiErrorPayload {
  error?: string;
  needsOffsite?: boolean;
  distanceMeters?: number;
  radiusMeters?: number;
}

export class ApiError extends Error {
  status: number;
  payload?: ApiErrorPayload;

  constructor(message: string, status: number, payload?: ApiErrorPayload) {
    super(message);
    this.status = status;
    this.payload = payload;
  }
}

export async function apiFetch<T>(
  url: string,
  options: RequestInit = {},
  retryOn401 = true
): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('X-Client', 'HadiriClient');
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (accessTokenMemory) {
    headers.set('Authorization', `Bearer ${accessTokenMemory}`);
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (res.status === 401 && retryOn401 && !url.includes('/auth/')) {
    const nextToken = await refreshAccessToken();
    if (nextToken) {
      return apiFetch<T>(url, options, false);
    }
  }

  if (!res.ok) {
    let payload: ApiErrorPayload = {};
    try {
      payload = (await res.json()) as ApiErrorPayload;
    } catch {
      payload = {};
    }
    throw new ApiError(
      payload.error || 'Terjadi kendala saat menghubungi server. Silakan coba lagi.',
      res.status,
      payload
    );
  }

  return (await res.json()) as T;
}
