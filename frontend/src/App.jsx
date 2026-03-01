import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import Layout          from './components/Layout';
import Login           from './pages/Login';
import Register        from './pages/Register';
import Search          from './pages/Search';
import Watchlist       from './pages/Watchlist';
import Watched         from './pages/Watched';
import TasteProfile    from './pages/TasteProfile';
import Recommendations from './pages/Recommendations';
import RandomPick      from './pages/RandomPick';
import Settings        from './pages/Settings';

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return (
    <div className="full-page-loader">
      <div className="loading-spinner" style={{ width: 32, height: 32 }}></div>
      <span>Loading CineVault…</span>
    </div>
  );
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function PublicRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) return <Navigate to="/search" replace />;
  return children;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login"    element={<PublicRoute><Login /></PublicRoute>} />
      <Route path="/register" element={<PublicRoute><Register /></PublicRoute>} />
      <Route path="/" element={<Navigate to="/search" replace />} />
      <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
        <Route path="search"          element={<Search />} />
        <Route path="watchlist"       element={<Watchlist />} />
        <Route path="watched"         element={<Watched />} />
        <Route path="taste"           element={<TasteProfile />} />
        <Route path="recommendations" element={<Recommendations />} />
        <Route path="random"          element={<RandomPick />} />
        <Route path="settings"        element={<Settings />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <AppRoutes />
      </ToastProvider>
    </AuthProvider>
  );
}
