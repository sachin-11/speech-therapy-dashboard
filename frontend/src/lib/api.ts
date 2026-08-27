import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { useAuthStore } from '../store/auth.store';
import type { AuthTokens } from '../types/auth';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api',
});

api.interceptors.request.use((config) => {
  const { accessToken } = useAuthStore.getState();
  if (accessToken) {
    config.headers.set('Authorization', `Bearer ${accessToken}`);
  }
  return config;
});

// Endpoints that legitimately return 401 as a normal response, not an
// "your session expired" signal — refreshing on these would be wrong
// (login: bad credentials; refresh: the refresh token itself is dead).
const AUTH_ENDPOINTS = ['/auth/login', '/auth/signup', '/auth/refresh'];

interface RetriableConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

// Multiple requests can 401 at the same moment (e.g. a page firing several
// calls right as the access token expires). Without this, each would kick
// off its own /auth/refresh call, and since refresh tokens rotate, all but
// the first would fail. Sharing one in-flight promise serializes them.
let refreshPromise: Promise<AuthTokens> | null = null;

async function refreshTokens(): Promise<AuthTokens> {
  const { refreshToken } = useAuthStore.getState();
  if (!refreshToken) {
    throw new Error('No refresh token available');
  }
  const { data } = await axios.post<AuthTokens>(
    `${api.defaults.baseURL}/auth/refresh`,
    { refreshToken },
  );
  return data;
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const { config, response } = error;
    const requestConfig = config as RetriableConfig | undefined;

    const isAuthEndpoint = AUTH_ENDPOINTS.some((endpoint) => requestConfig?.url?.includes(endpoint));

    if (response?.status !== 401 || !requestConfig || requestConfig._retry || isAuthEndpoint) {
      throw error;
    }

    requestConfig._retry = true;

    try {
      refreshPromise ??= refreshTokens();
      const tokens = await refreshPromise;
      useAuthStore.getState().setTokens(tokens);
      requestConfig.headers.set('Authorization', `Bearer ${tokens.accessToken}`);
      return api(requestConfig);
    } catch (refreshError) {
      useAuthStore.getState().clear();
      window.location.href = '/login';
      throw refreshError;
    } finally {
      refreshPromise = null;
    }
  },
);
