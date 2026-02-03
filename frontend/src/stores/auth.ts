import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { User, AuthCredentials } from '../types';
import { api } from '../services/api';

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
}

interface AuthActions {
  login: (credentials: AuthCredentials) => Promise<void>;
  logout: () => void;
  setUser: (user: User) => void;
  setToken: (token: string) => void;
  clearError: () => void;
  refreshUser: () => Promise<void>;
  setLoading: (loading: boolean) => void;
}

type AuthStore = AuthState & AuthActions;

const initialState: AuthState = {
  user: null,
  token: null,
  isAuthenticated: false,
  isLoading: false,
  error: null,
};

export const useAuthStore = create<AuthStore>()(
  persist(
    (set, get) => ({
      ...initialState,

      login: async (credentials: AuthCredentials) => {
        set({ isLoading: true, error: null });

        try {
          // Backend returns { access_token, refresh_token, token_type }
          const response = await api.post<{ access_token: string; refresh_token: string; token_type: string }>('/auth/login', credentials);
          const token = response.data.access_token;

          // Create a minimal user object from the JWT claims
          // The token contains: sub mod, username, role
          const tokenPayload = JSON.parse(atob(token.split('.')[1]));
          const user: User = {
            id: tokenPayload.sub,
            username: tokenPayload.username,
            email: `${tokenPayload.username}@localhost`,
            role: tokenPayload.role,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };

          set({
            user,
            token,
            isAuthenticated: true,
            isLoading: false,
            error: null,
          });
        } catch (error) {
          const errorMessage =
            error instanceof Error ? error.message : 'Login failed. Please try again.';

          set({
            user: null,
            token: null,
            isAuthenticated: false,
            isLoading: false,
            error: errorMessage,
          });

          throw error;
        }
      },

      logout: () => {
        // Call logout endpoint first while we still have the token
        // Ignore any errors - we're logging out anyway
        api.post('/auth/logout').catch(() => {});

        // Clear local state
        set({
          ...initialState,
        });
      },

      setUser: (user: User) => {
        set({ user });
      },

      setToken: (token: string) => {
        set({
          token,
          isAuthenticated: true,
        });
      },

      clearError: () => {
        set({ error: null });
      },

      setLoading: (loading: boolean) => {
        set({ isLoading: loading });
      },

      refreshUser: async () => {
        const { token } = get();

        if (!token) {
          set({ ...initialState });
          return;
        }

        try {
          const response = await api.get<User>('/auth/me');
          set({ user: response.data });
        } catch (error) {
          // If token is invalid, log out
          set({ ...initialState });
        }
      },
    }),
    {
      name: 'docktop-auth',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        isAuthenticated: state.isAuthenticated,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          state.setLoading(false);
        }
      },
    }
  )
);

// Selector hooks for commonly used values
export const useUser = () => useAuthStore((state) => state.user);
export const useToken = () => useAuthStore((state) => state.token);
export const useIsAuthenticated = () => useAuthStore((state) => state.isAuthenticated);
export const useAuthLoading = () => useAuthStore((state) => state.isLoading);
export const useAuthError = () => useAuthStore((state) => state.error);
