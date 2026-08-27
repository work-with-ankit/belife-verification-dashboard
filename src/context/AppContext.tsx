import { createContext, useContext, useReducer, type ReactNode, useMemo } from 'react';
import { appReducer, initialState, computeStats, type AppState, type AppAction } from './appReducer';

interface AppContextValue {
  state: AppState;
  dispatch: React.Dispatch<AppAction>;
  stats: ReturnType<typeof computeStats>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(appReducer, initialState);
  const stats = useMemo(() => computeStats(state), [state]);

  const value = useMemo(() => ({ state, dispatch, stats }), [state, stats]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
