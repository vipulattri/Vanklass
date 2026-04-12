// Server-side only: all API calls to the backend are proxied through this app.
// The browser never calls the backend directly. At request-time we send a Clerk
// session token as Authorization: Bearer <token>.

import { auth } from '@clerk/nextjs/server';
import { getApiUrl, apiConfig, USER_AGENT } from './api-config';
import type { ApiResponse } from './api-config';

if (
  process.env.NODE_ENV === 'development' &&
  process.env.NEXT_PUBLIC_USER_PROFILE_API_BASE_URL?.includes('https://')
) {
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
}

class ServerApiClient {
  private timeout: number;
  private retries: number;
  private defaultToken?: string | null;

  constructor(token?: string | null) {
    this.timeout = apiConfig.timeout;
    this.retries = apiConfig.retries;
    this.defaultToken = token;
  }

  private createHeaders(
    _endpoint: string,
    token?: string | null,
    omitContentType = false
  ): HeadersInit {
    const headers: Record<string, string> = {
      'User-Agent': USER_AGENT,
    };
    if (!omitContentType) {
      headers['Content-Type'] = 'application/json';
    }
    const authToken = token ?? this.defaultToken;
    if (authToken) {
      headers[apiConfig.auth.headerName] = `${apiConfig.auth.tokenPrefix} ${authToken}`;
    }
    return headers;
  }

  private async request<T>(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH',
    endpoint: string,
    data?: Record<string, unknown> | null,
    params?: Record<string, unknown>,
    token?: string | null
  ): Promise<ApiResponse<T>> {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), this.timeout);

      const fullUrl = getApiUrl(endpoint);
      const url = new URL(fullUrl);
      if (params) {
        Object.entries(params).forEach(([key, value]) => {
          if (value !== undefined && value !== null) {
            url.searchParams.append(key, String(value));
          }
        });
      }

      const headers = this.createHeaders(endpoint, token);

      const response = await fetch(url.toString(), {
        method,
        headers,
        body: data ? JSON.stringify(data) : undefined,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(
          (errorData as { message?: string })?.message || `HTTP ${response.status}`
        );
      }

      const responseData = await response.json();
      if (responseData.success !== undefined) {
        return responseData as ApiResponse<T>;
      }
      return { success: true, data: responseData } as ApiResponse<T>;
    } catch (error) {
      if (this.retries > 0 && this.shouldRetry(error)) {
        await this.delay(Math.pow(2, this.retries) * 1000);
        return this.request(method, endpoint, data, params, token);
      }
      throw error;
    }
  }

  private shouldRetry(error: unknown): boolean {
    if (error instanceof Error) {
      return error.name === 'AbortError' || error.message.includes('network');
    }
    return false;
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  setDefaultToken(token: string | null): void {
    this.defaultToken = token;
  }

  async get<T>(
    endpoint: string,
    params?: Record<string, unknown>,
    token?: string | null
  ): Promise<ApiResponse<T>> {
    return this.request<T>('GET', endpoint, undefined, params, token);
  }

  async post<T>(
    endpoint: string,
    data: Record<string, unknown>,
    token?: string | null
  ): Promise<ApiResponse<T>> {
    return this.request<T>('POST', endpoint, data, undefined, token);
  }

  async put<T>(
    endpoint: string,
    data: Record<string, unknown>,
    token?: string | null
  ): Promise<ApiResponse<T>> {
    return this.request<T>('PUT', endpoint, data, undefined, token);
  }

  async delete<T>(endpoint: string, token?: string | null): Promise<ApiResponse<T>> {
    return this.request<T>('DELETE', endpoint, undefined, undefined, token);
  }

  async patch<T>(
    endpoint: string,
    data: Record<string, unknown>,
    token?: string | null
  ): Promise<ApiResponse<T>> {
    return this.request<T>('PATCH', endpoint, data, undefined, token);
  }

  async postFormData<T>(
    endpoint: string,
    formData: FormData,
    token?: string | null
  ): Promise<ApiResponse<T>> {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), this.timeout);

      const fullUrl = getApiUrl(endpoint);
      const headers = this.createHeaders(endpoint, token ?? this.defaultToken, true);

      const response = await fetch(fullUrl, {
        method: 'POST',
        headers,
        body: formData,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(
          (errorData as { message?: string; error?: string })?.message ??
            (errorData as { message?: string; error?: string })?.error ??
            `HTTP ${response.status}`
        );
      }

      const responseData = await response.json();
      if ((responseData as ApiResponse<T>).success !== undefined) {
        return responseData as ApiResponse<T>;
      }
      return { success: true, data: responseData } as ApiResponse<T>;
    } catch (error) {
      if (this.retries > 0 && this.shouldRetry(error)) {
        await this.delay(Math.pow(2, this.retries) * 1000);
        return this.postFormData<T>(endpoint, formData, token);
      }
      throw error;
    }
  }
}

export function createServerApiClient(token?: string | null): ServerApiClient {
  return new ServerApiClient(token);
}

/**
 * Preferred way to call the backend from API routes or server components.
 * Gets the current request's Clerk token and returns a client that sends it as
 * Authorization: Bearer <token> on every request.
 */
export async function getServerApiWithClerkAuth(): Promise<ServerApiClient> {
  const { getToken } = await auth();
  const token = getToken ? await getToken() : null;
  return createServerApiClient(token);
}

/** Unauthenticated client (no Bearer token). Use getServerApiWithClerkAuth() for normal calls. */
export const serverApiClient = new ServerApiClient();

/** @deprecated Use getServerApiWithClerkAuth() so the backend receives the Clerk Bearer token. */
export const getServerApiClient = (): ServerApiClient => serverApiClient;

/**
 * Convenience methods; pass token per-call or use a client from getServerApiWithClerkAuth().
 * Example: const api = await getServerApiWithClerkAuth(); await api.get('/student-profiles/me');
 */
export const serverApi = {
  get: <T>(endpoint: string, params?: Record<string, unknown>, token?: string | null) =>
    serverApiClient.get<T>(endpoint, params, token),
  post: <T>(endpoint: string, data: Record<string, unknown>, token?: string | null) =>
    serverApiClient.post<T>(endpoint, data, token),
  put: <T>(endpoint: string, data: Record<string, unknown>, token?: string | null) =>
    serverApiClient.put<T>(endpoint, data, token),
  patch: <T>(endpoint: string, data: Record<string, unknown>, token?: string | null) =>
    serverApiClient.patch<T>(endpoint, data, token),
  delete: <T>(endpoint: string, token?: string | null) =>
    serverApiClient.delete<T>(endpoint, token),
};
