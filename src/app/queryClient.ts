import { QueryClient } from '@tanstack/react-query';
import { apiError } from '@/lib/api';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      // Asking again does not help when the server said no.
      retry: (count, err) => count < 2 && [0, 502, 503, 504].includes(apiError(err).status),
    },
  },
});
