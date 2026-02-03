import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

type Theme = 'light' | 'dark' | 'system';

interface ThemeState {
  theme: Theme;
}

interface ThemeActions {
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  getEffectiveTheme: () => 'light' | 'dark';
}

type ThemeStore = ThemeState & ThemeActions;

const getSystemTheme = (): 'light' | 'dark' => {
  if (typeof window !== 'undefined') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  }
  return 'light';
};

const applyTheme = (theme: Theme) => {
  if (typeof window === 'undefined') return;
  
  const root = window.document.documentElement;
  root.classList.remove('light', 'dark');

  if (theme === 'system') {
    const systemTheme = getSystemTheme();
    root.classList.add(systemTheme);
  } else {
    root.classList.add(theme);
  }
};

export const useThemeStore = create<ThemeStore>()(
  persist(
    (set, get) => ({
      theme: 'system',

      setTheme: (theme: Theme) => {
        applyTheme(theme);
        set({ theme });
      },

      toggleTheme: () => {
        const { theme, getEffectiveTheme } = get();
        
        if (theme === 'system') {
          // If system theme, switch to the opposite of current effective theme
          const effectiveTheme = getEffectiveTheme();
          const newTheme = effectiveTheme === 'dark' ? 'light' : 'dark';
          applyTheme(newTheme);
          set({ theme: newTheme });
        } else {
          // Toggle between light and dark
          const newTheme = theme === 'dark' ? 'light' : 'dark';
          applyTheme(newTheme);
          set({ theme: newTheme });
        }
      },

      getEffectiveTheme: () => {
        const { theme } = get();
        
        if (theme === 'system') {
          return getSystemTheme();
        }
        
        return theme;
      },
    }),
    {
      name: 'docktop-theme',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        theme: state.theme,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          applyTheme(state.theme);
        }
      },
    }
  )
);

// Listen for system theme changes
if (typeof window !== 'undefined') {
  window
    .matchMedia('(prefers-color-scheme: dark)')
    .addEventListener('change', () => {
      const { theme } = useThemeStore.getState();
      if (theme === 'system') {
        applyTheme('system');
      }
    });
}

// Selector hooks
export const useTheme = () => useThemeStore((state) => state.theme);
export const useSetTheme = () => useThemeStore((state) => state.setTheme);
export const useToggleTheme = () => useThemeStore((state) => state.toggleTheme);
export const useEffectiveTheme = () => useThemeStore((state) => state.getEffectiveTheme());
