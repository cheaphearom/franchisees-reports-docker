import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import type { SessionUser } from '../../shared/types';
import { api, ApiError } from './api';

export function useSession() {
  return useQuery<SessionUser | null>({
    queryKey: ['me'],
    queryFn: async () => {
      try {
        return await api.me();
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }
    },
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export function useLogout() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  return async () => {
    await api.logout().catch(() => undefined);
    // Start from the Daily summary on the next login, not the page the last user was on.
    navigate('/', { replace: true });
    // Mark the user as logged out first, so the app switches to the login page straight away.
    // (Clearing the whole cache first detached the app from the 'me' query, so it kept showing
    // the old page until a refresh.) Then drop everyone else's cached report data.
    qc.setQueryData(['me'], null);
    qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
  };
}
