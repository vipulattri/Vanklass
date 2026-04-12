// Backend API Configuration
// Handles configuration for HTTPS backend API endpoints (aligned with vanklass-learner-dashboard)

export const USER_AGENT = 'VanKlass-Landing/1.0.0';

export const apiConfig = {
  /** Base URL for the user profile backend API (e.g. https://userprofile-api.example.com) */
  baseUrl: process.env.NEXT_PUBLIC_USER_PROFILE_API_BASE_URL,

  apiVersion: process.env.NEXT_PUBLIC_API_VERSION || 'v1',

  timeout: parseInt(process.env.NEXT_PUBLIC_API_TIMEOUT || '10000', 10),

  retries: parseInt(process.env.NEXT_PUBLIC_API_RETRIES || '3', 10),

  auth: {
    autoIncludeAuth: process.env.NEXT_PUBLIC_API_AUTO_AUTH !== 'false',
    headerName: process.env.NEXT_PUBLIC_API_AUTH_HEADER || 'Authorization',
    tokenPrefix: process.env.NEXT_PUBLIC_API_TOKEN_PREFIX || 'Bearer',
  },

  /** Endpoints – extend as you add backend routes */
  endpoints: {
    // Example: health or public endpoints
    health: '/health',
    // Add more as needed, e.g. onboarding, profile, etc.
  },
};

/**
 * Resolves full URL for a backend endpoint. All backend calls are made from the server
 * (proxied); the path is appended to NEXT_PUBLIC_USER_PROFILE_API_BASE_URL.
 */
export function getApiUrl(endpoint: string): string {
  if (!apiConfig.baseUrl) {
    throw new Error(
      'User profile API base URL is not configured. Set NEXT_PUBLIC_USER_PROFILE_API_BASE_URL in .env.local'
    );
  }
  const base = apiConfig.baseUrl.replace(/\/$/, '');
  const path = endpoint.replace(/^\//, '');
  return `${base}/${path}`;
}

export function validateApiConfig(): boolean {
  return !!apiConfig.baseUrl;
}

// Response types
export interface ApiResponse<T = unknown> {
  data: T;
  message?: string;
  success: boolean;
  error?: string;
}

export interface ApiError {
  message: string;
  code?: string;
  status?: number;
  details?: unknown;
}

export interface PaginationParams {
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface PaginatedResponse<T> {
  items: T[];
  total?: number;
  pages?: number;
  currentPage?: number;
  limit?: number;
}

export interface FilterParams {
  search?: string;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
  [key: string]: string | number | boolean | string[] | undefined;
}
