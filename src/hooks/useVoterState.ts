import { useCallback, useEffect, useRef, useState } from 'react';
import type { VoterState } from '../../shared/types';
import { ApiError, api } from '../lib/api';

type LoadMode = 'initial' | 'silent' | 'manual';

export interface UseVoterStateResult {
  state: VoterState | null;
  error: ApiError | null;
  loading: boolean;
  refreshing: boolean;
  refresh: (mode?: Exclude<LoadMode, 'initial'>) => Promise<VoterState | null>;
}

export function useVoterState(token: string | undefined): UseVoterStateResult {
  const [state, setState] = useState<VoterState | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const stateRef = useRef<VoterState | null>(null);
  const requestIdRef = useRef(0);

  const load = useCallback(
    async (mode: LoadMode): Promise<VoterState | null> => {
      if (!token) {
        stateRef.current = null;
        setState(null);
        setError(new ApiError(401, 'INVALID_LINK', 'Este acceso no es válido. Vuelve al link general y elige tu nombre.'));
        setLoading(false);
        return null;
      }

      const requestId = ++requestIdRef.current;
      if (mode === 'initial') setLoading(true);
      if (mode === 'manual') setRefreshing(true);

      try {
        const next = await api.getMe(token);
        if (requestId === requestIdRef.current) {
          stateRef.current = next;
          setState(next);
          setError(null);
        }
        return next;
      } catch (caught) {
        const apiError =
          caught instanceof ApiError
            ? caught
            : new ApiError(0, 'UNKNOWN_ERROR', 'Ocurrió un error inesperado. Inténtalo de nuevo.');
        if (requestId === requestIdRef.current) {
          const shouldSurface =
            mode === 'initial' ||
            stateRef.current === null ||
            apiError.status === 401 ||
            apiError.status === 503;
          if (shouldSurface) {
            stateRef.current = null;
            setState(null);
            setError(apiError);
          }
        }
        return null;
      } finally {
        if (requestId === requestIdRef.current) {
          if (mode === 'initial') setLoading(false);
          if (mode === 'manual') setRefreshing(false);
        } else if (mode === 'manual') {
          setRefreshing(false);
        }
      }
    },
    [token],
  );

  useEffect(() => {
    stateRef.current = null;
    setState(null);
    setError(null);
    void load('initial');

    const interval = window.setInterval(() => {
      void load('silent');
    }, 60_000);
    const handleFocus = () => {
      void load('silent');
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') void load('silent');
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      requestIdRef.current += 1;
      window.clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [load]);

  const refresh = useCallback(
    (mode: Exclude<LoadMode, 'initial'> = 'manual') => load(mode),
    [load],
  );

  return { state, error, loading, refreshing, refresh };
}
