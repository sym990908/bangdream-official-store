export class ApiError extends Error {
  status: number;
  code: string;
  data: any;
  constructor(status: number, code: string, message: string, data?: any) {
    super(message);
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

export function getStoredToken(): string {
  return localStorage.getItem('bd_store_token') || '';
}

export function setStoredToken(token: string) {
  if (token) localStorage.setItem('bd_store_token', token);
  else localStorage.removeItem('bd_store_token');
}

export function getStoredSite(): 'cn' | 'global' {
  const s = localStorage.getItem('bd_store_site');
  return s === 'global' ? 'global' : 'cn';
}

export async function apiRequest<T = any>(
  path: string,
  options: {
    method?: string;
    body?: any;
    siteCode?: 'cn' | 'global';
    headers?: Record<string, string>;
  } = {}
): Promise<T> {
  const site = options.siteCode || getStoredSite();
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'X-Site-Code': site,
    ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const resp = await fetch(path, {
    method: options.method || 'GET',
    headers,
    credentials: 'include',
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const text = await resp.text();
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }

  if (!resp.ok) {
    throw new ApiError(
      resp.status,
      data?.error || 'REQUEST_FAILED',
      data?.message || data?.error || `HTTP ${resp.status}`,
      data
    );
  }
  return data as T;
}
