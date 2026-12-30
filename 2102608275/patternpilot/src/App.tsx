import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { CommandPalette } from './components/CommandPalette';
import { WorkspaceLoader } from './components/WorkspaceLoader';
import { PREMIUM_EASE, ScrollProgressBar } from './components/MotionPrimitives';
import { HomePage } from './pages/HomePage';
import { TryItPage } from './pages/TryItPage';
import { DocsPage } from './pages/DocsPage';
import { PatternsPage } from './pages/PatternsPage';
import { LoginPage } from './pages/LoginPage';

function normalizePath(pathname: string): string {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/app' || clean === '/docs' || clean === '/patterns' || clean === '/login') {
    return clean;
  }
  return '/';
}

function AppShell() {
  const { user, authReady } = useAuth();
  const [currentPath, setCurrentPath] = useState<string>(() =>
    normalizePath(window.location.pathname)
  );
  const [routeSearch, setRouteSearch] = useState<string>(() => window.location.search);
  const [commandOpen, setCommandOpen] = useState(false);
  const [showLoader, setShowLoader] = useState(true);

  const handleLoaderComplete = useCallback(() => {
    setShowLoader(false);
  }, []);

  useEffect(() => {
    const normalized = normalizePath(window.location.pathname);
    if (normalized === '/' && window.location.pathname !== '/') {
      window.history.replaceState({}, '', '/');
      setCurrentPath('/');
      setRouteSearch('');
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setCurrentPath(normalizePath(window.location.pathname));
      setRouteSearch(window.location.search);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Once signed in from /login, take the user smoothly to the Home page
  useEffect(() => {
    if (authReady && user && currentPath === '/login') {
      window.history.replaceState({}, '', '/');
      setCurrentPath('/');
      setRouteSearch('');
      window.scrollTo({ top: 0 });
    }
  }, [authReady, user, currentPath]);

  // Keep canonical link and og:url aligned with the current route
  useEffect(() => {
    const canonicalUrl = `${window.location.origin}${currentPath === '/' ? '/' : currentPath}`;
    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (canonical) canonical.href = canonicalUrl;
    const ogUrl = document.querySelector<HTMLMetaElement>('meta[property="og:url"]');
    if (ogUrl) ogUrl.content = canonicalUrl;
  }, [currentPath]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (currentPath === '/login' && !user) return;
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentPath, user]);

  const navigate = useCallback(
    (target: string) => {
      const qIndex = target.indexOf('?');
      const pathname = qIndex >= 0 ? target.slice(0, qIndex) : target;
      const search = qIndex >= 0 ? target.slice(qIndex) : '';
      const normalized = normalizePath(pathname);

      // Avoid sending already-signed-in users to /login
      if (normalized === '/login' && user) {
        window.history.pushState({}, '', '/');
        setCurrentPath('/');
        setRouteSearch('');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      window.history.pushState({}, '', `${normalized}${search}`);
      setCurrentPath(normalized);
      setRouteSearch(search);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [user]
  );

  const replaceSearch = useCallback((nextSearch: string) => {
    setRouteSearch(nextSearch);
    const url = `${window.location.pathname}${nextSearch}`;
    window.history.replaceState({}, '', url);
  }, []);

  const handleCloseCommand = useCallback(() => {
    setCommandOpen(false);
  }, []);

  return (
    <>
      <WorkspaceLoader
        visible={showLoader}
        authReady={authReady}
        onComplete={handleLoaderComplete}
      />

      {currentPath === '/login' && !user ? (
        <AnimatePresence mode="wait">
          <motion.div
            key="login-page"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 0.99 }}
            transition={{ duration: 0.3, ease: PREMIUM_EASE }}
          >
            <LoginPage onBackHome={() => navigate('/')} />
          </motion.div>
        </AnimatePresence>
      ) : (
        <div className="flex min-h-screen flex-col bg-[var(--surface-canvas)] text-[var(--ink-primary)] transition-colors duration-300">
          <ScrollProgressBar />
          <Navbar
            currentPath={currentPath}
            onNavigate={navigate}
            onOpenCommandPalette={() => setCommandOpen(true)}
          />

          <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
            <AnimatePresence mode="wait">
              <motion.div
                key={currentPath}
                initial={{ opacity: 0, y: 14, scale: 0.996 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.996 }}
                transition={{ duration: 0.3, ease: PREMIUM_EASE }}
              >
                {currentPath === '/' && <HomePage onNavigate={navigate} />}
                {currentPath === '/app' && (
                  <TryItPage
                    search={routeSearch}
                    onNavigate={navigate}
                    onReplaceSearch={replaceSearch}
                  />
                )}
                {currentPath === '/docs' && <DocsPage />}
                {currentPath === '/patterns' && (
                  <PatternsPage
                    search={routeSearch}
                    onNavigate={navigate}
                    onReplaceSearch={replaceSearch}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </main>

          <Footer onNavigate={navigate} />
          <CommandPalette
            open={commandOpen}
            onClose={handleCloseCommand}
            onNavigate={navigate}
          />
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <ThemeProvider>
          <ToastProvider>
            <AuthProvider>
              <AppShell />
            </AuthProvider>
          </ToastProvider>
        </ThemeProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}
