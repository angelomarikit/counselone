import { focusManager, QueryClient } from '@tanstack/react-query'

focusManager.setEventListener(() => () => {})

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      retry: 1,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
    },
  },
})