import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StudioShell } from './components/StudioShell';
import { SurfaceView } from './views/SurfaceView';
import { ContactView } from './views/ContactView';
import { ShaderView } from './views/ShaderView';
import { MotionView } from './views/MotionView';
import { TwinView } from './views/TwinView';
import { HomeView } from './views/HomeView';

// Scale-model pages (/s2s/*): split into their own chunk with their CSS and fonts,
// so the initial bundle budget only covers Lumen Studio.
const S2SRoutes = lazy(() => import('./s2s'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: false,
    },
  },
});

export const AppRoutes: React.FC = () => (
  <Routes>
    <Route
      path="/s2s/*"
      element={
        <Suspense fallback={<p role="status">Loading the scale model…</p>}>
          <S2SRoutes />
        </Suspense>
      }
    />
    <Route element={<StudioShell />}>
      <Route path="/" element={<HomeView />} />
      <Route path="/surface" element={<SurfaceView />} />
      <Route path="/contact" element={<ContactView />} />
      <Route path="/shader" element={<ShaderView />} />
      <Route path="/motion" element={<MotionView />} />
      <Route path="/twin" element={<TwinView />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Route>
  </Routes>
);

export const App: React.FC = () => (
  <QueryClientProvider client={queryClient}>
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <AppRoutes />
    </BrowserRouter>
  </QueryClientProvider>
);

export default App;
