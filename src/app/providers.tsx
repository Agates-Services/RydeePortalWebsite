import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';
import { Toaster } from '@/components/toast';
import { usePrefs } from '@/stores/prefs';

function DocumentPrefs() {
  const lang = usePrefs((s) => s.lang);
  const theme = usePrefs((s) => s.theme);
  useEffect(() => {
    const el = document.documentElement;
    el.lang = lang;
    el.dir = lang === 'ur' ? 'rtl' : 'ltr';
    el.dataset.theme = theme;
  }, [lang, theme]);
  return null;
}

export function Providers({ client, children }: { client: QueryClient; children: ReactNode }) {
  return (
    <QueryClientProvider client={client}>
      <DocumentPrefs />
      {children}
      <Toaster />
    </QueryClientProvider>
  );
}
