import { useState } from 'react';
import type { AppProps } from 'next/app';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import '@/styles/workspace.css';

const theme = createTheme({
  palette: { primary: { main: '#134e70' }, error: { main: '#ad353e' } },
  typography: { fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' },
  shape: { borderRadius: 9 },
  components: {
    MuiButton: { styleOverrides: { root: { textTransform: 'none', fontWeight: 650, whiteSpace: 'nowrap' } } },
  },
});

const App = ({ Component, pageProps }: AppProps) => {
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }));
  return <ThemeProvider theme={theme}>
    <QueryClientProvider client={queryClient}><Component {...pageProps} /></QueryClientProvider>
    <Toaster position="bottom-right" expand visibleToasts={3} duration={5000} richColors closeButton
      toastOptions={{ closeButtonAriaLabel: 'Dismiss notification', classNames: { success: 'success-toast' } }} />
  </ThemeProvider>;
};

export default App;
