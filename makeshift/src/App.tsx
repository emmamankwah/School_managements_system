import { useMemo } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, type RouterHistory } from '@tanstack/react-router';
import { createAppQueryClient } from './queries';
import { createAppRouter } from './router';

export interface AppProps {
  queryClient?: QueryClient;
  history?: RouterHistory;
}

export default function App({ queryClient: providedClient, history }: AppProps = {}) {
  const queryClient = useMemo(
    () => providedClient ?? createAppQueryClient(),
    [providedClient],
  );
  const router = useMemo(() => createAppRouter(history), [history]);

  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}
