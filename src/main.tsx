import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { Providers } from '@/app/providers';
import { createQueryClient } from '@/app/queryClient';
import { createRouter } from '@/app/router';
import '@/styles/index.css';

const queryClient = createQueryClient();
const router = createRouter();

async function start() {
  if (import.meta.env.VITE_MOCK_API === 'true') (await import('@/mocks/api/server')).installMockApi();
  createRoot(document.getElementById('app')!).render(
    <StrictMode>
      <Providers client={queryClient}>
        <RouterProvider router={router} />
      </Providers>
    </StrictMode>,
  );
}

void start();
