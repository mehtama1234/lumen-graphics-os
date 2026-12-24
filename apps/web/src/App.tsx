import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StudioShell } from './components/StudioShell';

const HomeView = lazy(() =>
  import('./views/HomeView').then((m) => ({ default: m.HomeView })),
);
const SurfaceView = lazy(() =>
  import('./views/SurfaceView').then((m) => ({ default: m.SurfaceView })),
);
const ContactView = lazy(() =>
  import('./views/ContactView').then((m) => ({ default: m.ContactView })),
);
const ShaderView = lazy(() =>
  import('./views/ShaderView').then((m) => ({ default: m.ShaderView })),
);
const MotionView = lazy(() =>
  import('./views/MotionView').then((m) => ({ default: m.MotionView })),
);
const TwinView = lazy(() =>
  import('./views/TwinView').then((m) => ({ default: m.TwinView })),
);
const ProceduralCsgView = lazy(() =>
  import('./views/ProceduralCsgView').then((m) => ({ default: m.ProceduralCsgView })),
);
const ConferenceView = lazy(() => import('./views/ConferenceView'));

// Scale-model pages (/guide/*): split into their own chunk with their CSS and fonts,
// so the initial bundle budget only covers Lumen Studio.
const GuideRoutes = lazy(() => import('./guide'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: false,
    },
  },
});

const LazyStage: React.FC<{ label: string; children: React.ReactNode }> = ({
  label,
  children,
}) => (
  <Suspense fallback={<div className="sd-card" role="status">{label}</div>}>
    {children}
  </Suspense>
);

export const AppRoutes: React.FC = () => (
  <Routes>
    <Route
      path="/guide/*"
      element={
        <Suspense fallback={<p role="status">Loading the scale model…</p>}>
          <GuideRoutes />
        </Suspense>
      }
    />
    <Route element={<StudioShell />}>
      <Route
        path="/"
        element={
          <LazyStage label="Loading Lumen Studio...">
            <HomeView />
          </LazyStage>
        }
      />
      <Route
        path="/surface"
        element={
          <LazyStage label="Loading Surface...">
            <SurfaceView />
          </LazyStage>
        }
      />
      <Route
        path="/contact"
        element={
          <LazyStage label="Loading Contact...">
            <ContactView />
          </LazyStage>
        }
      />
      <Route
        path="/shader"
        element={
          <LazyStage label="Loading Shader...">
            <ShaderView />
          </LazyStage>
        }
      />
      <Route
        path="/motion"
        element={
          <LazyStage label="Loading Motion...">
            <MotionView />
          </LazyStage>
        }
      />
      <Route
        path="/twin"
        element={
          <LazyStage label="Loading Twin...">
            <TwinView />
          </LazyStage>
        }
      />
      <Route
        path="/procedural-csg"
        element={
          <LazyStage label="Loading CSG Workbench...">
            <ProceduralCsgView />
          </LazyStage>
        }
      />
      <Route
        path="/csg"
        element={
          <LazyStage label="Loading CSG Workbench...">
            <ProceduralCsgView />
          </LazyStage>
        }
      />
      <Route
        path="/conference"
        element={
          <LazyStage label="Loading SIGGRAPH 2026 Conference Suite...">
            <ConferenceView />
          </LazyStage>
        }
      />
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
