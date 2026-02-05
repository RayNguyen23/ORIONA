/**
 * Oriona server API client (highest security).
 * Token from secure storage; on 401 clear token and emit OrionaUnauthorized for global signOut.
 */
import { DeviceEventEmitter } from 'react-native';
import { env } from './env';
import { getToken, setToken } from './tokenStorage';

export { getToken, setToken };

const REQUEST_TIMEOUT_MS = 25000;
const BASE = (env.orionaApiUrl ?? 'http://localhost:3001').trim().replace(/\/$/, '');

export function getApiBaseUrl(): string {
  return BASE;
}

function fullUrl(path: string): string {
  return path.startsWith('http') ? path : `${BASE}${path.startsWith('/') ? path : `/${path}`}`;
}

export const UNAUTHORIZED_EVENT = 'OrionaUnauthorized';

function dispatchUnauthorized(): void {
  setToken(null).then(() => {
    DeviceEventEmitter.emit(UNAUTHORIZED_EVENT);
  });
}

async function request<T>(
  path: string,
  options: RequestInit & { skipAuth?: boolean } = {}
): Promise<T> {
  const { skipAuth, ...rest } = options;
  const url = fullUrl(path);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'ngrok-skip-browser-warning': 'true',
    ...((rest.headers as Record<string, string>) || {}),
  };
  if (!skipAuth) {
    const token = await getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      ...rest,
      headers,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      dispatchUnauthorized();
      throw new Error((data as { error?: string }).error || 'Session expired. Please sign in again.');
    }
    if (!res.ok) {
      throw new Error((data as { error?: string }).error || `Request failed: ${res.status}`);
    }
    return data as T;
  } catch (err: unknown) {
    clearTimeout(timeoutId);
    if (err instanceof Error) {
      if (err.name === 'AbortError') {
        throw new Error(`Request timeout. Server: ${BASE}`);
      }
      const msg = err.message || 'Network request failed';
      if (msg.includes('Network request failed') || msg.includes('fetch')) {
        throw new Error(
          `${msg}. Check EXPO_PUBLIC_ORIONA_API_URL in .env (current: ${BASE}). Server reachable?`
        );
      }
      throw err;
    }
    throw new Error(`Network error. Server: ${BASE}`);
  }
}

// --- Auth ---
export type LoginResponse = {
  success?: boolean;
  token?: string;
  needs2FA?: boolean;
  challengeToken?: string;
  message?: string;
  data?: { token?: string; user?: unknown };
};

export const auth = {
  login: (email: string, password: string) =>
    request<LoginResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
      skipAuth: true,
    }),
  verify2FALogin: (challengeToken: string, code: string) =>
    request<{ success?: boolean; token?: string; data?: { token?: string; user?: unknown } }>(
      '/api/auth/2fa/verify-login',
      {
        method: 'POST',
        body: JSON.stringify({ challengeToken, code }),
        skipAuth: true,
      }
    ),
  get2FAStatus: () =>
    request<{ two_factor_enabled: boolean }>('/api/auth/2fa/status'),
  setup2FA: () =>
    request<{ secret: string; otpauth_url: string }>('/api/auth/2fa/setup', {
      method: 'POST',
    }),
  verify2FA: (code: string) =>
    request<{ success?: boolean; two_factor_enabled?: boolean }>('/api/auth/2fa/verify', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),
  disable2FA: (password: string, code: string) =>
    request<{ success?: boolean; two_factor_enabled?: boolean }>('/api/auth/2fa/disable', {
      method: 'POST',
      body: JSON.stringify({ password, code }),
    }),
  register: (email: string, password: string) =>
    request<{ success?: boolean; data?: { token?: string; user?: unknown; recoveryKey?: string } }>(
      '/api/auth/register',
      { method: 'POST', body: JSON.stringify({ email, password }), skipAuth: true }
    ),
  loginWithRecoveryKey: (recoveryKey: string) =>
    request<{ success?: boolean; token?: string; data?: { token?: string; user?: unknown } }>(
      '/api/auth/login-with-recovery-key',
      { method: 'POST', body: JSON.stringify({ recoveryKey: recoveryKey.trim() }), skipAuth: true }
    ),
  me: () => request<{ authenticated?: boolean; user?: { id: string; uuid?: string; email: string; balance: number; role: string; created_at: string } }>('/api/auth/me'),
};

// --- Profile ---
export type ProfileResponse = {
  id: number | string;
  email: string;
  wallet_balance: number;
  wallet_address?: string | null;
  total_yield_rate: number;
  xp: number;
  level: number;
  rank_percentile: number;
  todays_earnings: number;
  yesterdays_earnings: number;
  earnings_sparkline: number[];
  created_at: string;
  updated_at: string;
};

export const profile = {
  get: () => request<ProfileResponse>('/api/profile'),
  update: (data: { wallet_address?: string | null }) =>
    request<{ success: boolean; message?: string }>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
};

// --- Assets ---
export type AssetListItem = {
  id: string;
  name: string;
  description: string;
  image_url: string;
  total_value: number;
  fragment_price: number;
  total_fragments: number;
  available_fragments: number;
  base_yield_percent: number;
  current_yield_percent: number;
  category: string;
  created_at: string;
};

export const assets = {
  all: (params?: { search?: string; category?: string; sort?: string }) => {
    const q = params && Object.keys(params).length > 0
      ? `?${new URLSearchParams(params as Record<string, string>).toString()}`
      : '';
    return request<AssetListItem[]>(`/api/assets/all${q}`);
  },
  details: (id: string) =>
    request<{
      id: string;
      name: string;
      description: string;
      image_url: string;
      total_value: number;
      fragment_price: number;
      total_fragments: number;
      available_fragments: number;
      base_yield_percent: number;
      current_yield_percent: number;
      category: string;
      created_at: string;
      price_history?: Array<{ price: number; timestamp: string }>;
    }>(`/api/assets/details/${encodeURIComponent(String(id))}`, { skipAuth: true }),
  myPortfolio: () =>
    request<Array<{ fragment_count: number; name: string; fragment_price: number; apy: number; currentPrice?: number; currentValuation?: number; profitPerSec?: number }>>('/api/assets/my-portfolio'),
  holders: (assetId: string) =>
    request<Array<{ wallet_address: string; fragment_count: number }>>(`/api/assets/holders/${encodeURIComponent(String(assetId))}`),
};

// --- Portfolio / fragments ---
export const portfolio = {
  fragments: () =>
    request<Array<{
      id: number | string;
      user_id: number | string;
      asset_id: number | string;
      fragments_owned: number;
      purchase_price_avg: number;
      drip_enabled?: boolean;
      created_at: string;
      updated_at: string;
      asset?: {
        id: string;
        name: string;
        description: string;
        image_url: string;
        total_value: number;
        fragment_price: number;
        total_fragments: number;
        available_fragments: number;
        base_yield_percent: number;
        current_yield_percent: number;
        category: string;
        created_at: string;
      };
    }>>('/api/portfolio/fragments'),
  setDrip: (assetId: string, enabled: boolean) =>
    request<{ success: boolean; drip_enabled: boolean }>('/api/portfolio/drip', {
      method: 'PUT',
      body: JSON.stringify({ assetId: String(assetId), enabled }),
    }),
};

// --- Trade ---
export const trade = {
  buy: (assetId: string, quantity: number) =>
    request<{ success?: boolean; message?: string; transaction?: unknown }>('/api/trade/buy', {
      method: 'POST',
      body: JSON.stringify({ assetId: String(assetId), quantity }),
    }),
  sell: (assetId: string, quantity: number) =>
    request<{ success?: boolean; message?: string; transaction?: unknown }>('/api/trade/sell', {
      method: 'POST',
      body: JSON.stringify({ assetId: String(assetId), quantity }),
    }),
};

// --- Transactions ---
export const transactions = {
  list: (params?: { limit?: number; offset?: number; type?: string; from_date?: string; to_date?: string }) => {
    const q = params && Object.keys(params).length > 0
      ? `?${new URLSearchParams(params as Record<string, string>).toString()}`
      : '';
    return request<unknown[]>(`/api/transactions${q}`);
  },
};

// --- Watchlist (favorites) ---
export const watchlist = {
  list: () =>
    request<{ asset_ids: string[]; favorites: { asset_id: string; created_at: string }[] }>('/api/watchlist'),
  add: (assetId: string) =>
    request<{ success: boolean; asset_id: string }>('/api/watchlist', {
      method: 'POST',
      body: JSON.stringify({ assetId: String(assetId) }),
    }),
  remove: (assetId: string) =>
    request<{ success: boolean; removed: boolean }>(`/api/watchlist/${encodeURIComponent(String(assetId))}`, {
      method: 'DELETE',
    }),
  check: (assetId: string) =>
    request<{ is_favorite: boolean }>(`/api/watchlist/check/${encodeURIComponent(String(assetId))}`),
};

// --- Price alerts ---
export type PriceAlert = {
  id: number;
  asset_id: string;
  asset_name: string;
  asset_image_url: string;
  target_price: number;
  direction: 'above' | 'below';
  is_triggered: boolean;
  created_at: string;
  triggered_at: string | null;
};

export const priceAlerts = {
  list: (params?: { triggered?: 'true' | 'false' }) => {
    const q = params?.triggered ? `?triggered=${params.triggered}` : '';
    return request<PriceAlert[]>(`/api/price-alerts${q}`);
  },
  create: (assetId: string, targetPrice: number, direction: 'above' | 'below') =>
    request<{ success: boolean; id: number; asset_id: string; target_price: number; direction: string }>(
      '/api/price-alerts',
      {
        method: 'POST',
        body: JSON.stringify({ assetId: String(assetId), targetPrice: Number(targetPrice), direction }),
      }
    ),
  delete: (id: number | string) =>
    request<{ success: boolean; removed: boolean }>(`/api/price-alerts/${id}`, { method: 'DELETE' }),
};

// --- Market ---
export const market = {
  stats: () =>
    request<{ id?: string; timestamp?: string; total_tvl: number; volume_24h: number; fees_24h: number; trades_last_hour: number; active_users: number }>('/api/market/stats'),
  trending: () => request<unknown[]>('/api/market/trending'),
  whaleActivity: () => request<unknown[]>('/api/market/whale-activity'),
};

// --- Ghost events ---
export const ghostEvents = {
  active: () =>
    request<{
      id?: string;
      name?: string;
      type?: 'positive' | 'negative';
      description?: string;
      effect?: string;
      yield_modifier?: number;
      trading_tax_modifier?: number;
      duration_minutes?: number;
      is_active?: boolean;
      started_at?: string | null;
      ends_at?: string | null;
      created_at?: string;
    } | null>('/api/ghost-events/active'),
};

/** Resolve asset image_url to full URL when it is a path like /uploads/... */
export function assetImageUrl(imageUrl: string | undefined): string {
  if (!imageUrl) return '';
  if (imageUrl.startsWith('http')) return imageUrl;
  return `${BASE}${imageUrl.startsWith('/') ? imageUrl : `/${imageUrl}`}`;
}

/** URL for OBJ preview (truncated) to avoid loading huge files (e.g. 1.6M lines) on mobile. */
export function assetObjPreviewUrl(assetId: string, maxLines?: number): string {
  const q = maxLines != null ? `?maxLines=${maxLines}` : '';
  return `${BASE}/api/assets/preview/${encodeURIComponent(assetId)}${q}`;
}

/** URL for server 3D viewer (same as admin iframe). Use in WebView to display GLB/OBJ. */
export function assetViewerUrl(assetId: string, format: 'glb' | 'obj'): string {
  return `${BASE}/viewer/${encodeURIComponent(assetId)}?format=${format}`;
}

/** Use a placeholder when the asset has an .obj file (not an image). RN Image cannot render .obj. */
const ASSET_PLACEHOLDER_URI = 'https://via.placeholder.com/400x300/1a1a2e/eee?text=3D+Asset';

export function assetDisplayImageUrl(imageUrl: string | undefined): string {
  const lower = (imageUrl?.toLowerCase?.() ?? '') || '';
  if (!imageUrl || lower.endsWith('.obj') || lower.endsWith('.glb') || lower.endsWith('.gltf')) {
    return ASSET_PLACEHOLDER_URI;
  }
  const resolved = assetImageUrl(imageUrl);
  return resolved || ASSET_PLACEHOLDER_URI;
}
