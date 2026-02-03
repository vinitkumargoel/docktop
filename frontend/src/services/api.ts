import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import type { ApiError } from '../types';

// Create axios instance with default config
export const api: AxiosInstance = axios.create({
  baseURL: '/api',
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    // Get token from localStorage (matches Zustand persist storage)
    const authStorage = localStorage.getItem('docktop-auth');
    
    if (authStorage) {
      try {
        const authState = JSON.parse(authStorage);
        const token = authState?.state?.token;
        
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
      } catch (error) {
        // If parsing fails, continue without token
        console.error('Failed to parse auth storage:', error);
      }
    }

    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor for error handling
api.interceptors.response.use(
  (response) => {
    return response;
  },
  (error: AxiosError<ApiError>) => {
    const { response } = error;

    // Handle 401 Unauthorized - token expired or invalid
    if (response?.status === 401) {
      // Clear auth storage
      localStorage.removeItem('docktop-auth');
      
      // Redirect to login page if not already there
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }

    // Handle 403 Forbidden
    if (response?.status === 403) {
      console.error('Access denied:', response.data?.message);
    }

    // Handle 404 Not Found
    if (response?.status === 404) {
      console.error('Resource not found:', response.data?.message);
    }

    // Handle 500+ Server Errors
    if (response?.status && response.status >= 500) {
      console.error('Server error:', response.data?.message);
    }

    // Create a normalized error message
    const errorMessage = response?.data?.message || error.message || 'An unexpected error occurred';
    
    // Attach error details to the error object
    const enhancedError = new Error(errorMessage) as Error & { 
      statusCode?: number;
      details?: Record<string, unknown>;
    };
    enhancedError.statusCode = response?.status;
    enhancedError.details = response?.data?.details;

    return Promise.reject(enhancedError);
  }
);

// Utility function to set auth token programmatically
export const setAuthToken = (token: string | null): void => {
  if (token) {
    api.defaults.headers.common.Authorization = `Bearer ${token}`;
  } else {
    delete api.defaults.headers.common.Authorization;
  }
};

// Utility function to create a cancel token for requests
export const createCancelToken = () => {
  const controller = new AbortController();
  return {
    signal: controller.signal,
    cancel: () => controller.abort(),
  };
};

// Generic API request helpers
export const apiHelpers = {
  get: async <T>(url: string, params?: Record<string, unknown>) => {
    const response = await api.get<T>(url, { params });
    return response.data;
  },

  post: async <T>(url: string, data?: unknown) => {
    const response = await api.post<T>(url, data);
    return response.data;
  },

  put: async <T>(url: string, data?: unknown) => {
    const response = await api.put<T>(url, data);
    return response.data;
  },

  patch: async <T>(url: string, data?: unknown) => {
    const response = await api.patch<T>(url, data);
    return response.data;
  },

  delete: async <T>(url: string) => {
    const response = await api.delete<T>(url);
    return response.data;
  },
};

export default api;
