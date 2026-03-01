import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api, { authService, tokenStorage } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user,    setUser]    = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  // Restore session from localStorage on app start
  useEffect(() => {
    async function restoreSession() {
      const token = tokenStorage.getAccess();
      if (!token) { setLoading(false); return; }

      try {
        const { data } = await authService.getProfile();
        setUser({ id: data.id, email: data.email, displayName: data.displayName, photoUrl: data.photoUrl });
        setProfile(data);
      } catch {
        // Token invalid / expired beyond refresh — clear storage
        tokenStorage.clearAll();
      } finally {
        setLoading(false);
      }
    }
    restoreSession();
  }, []);

  async function login(email, password) {
    const { data } = await authService.login({ email, password });
    tokenStorage.setTokens(data.accessToken, data.refreshToken);
    setUser(data.user);
    setProfile(null); // will be fetched lazily
    return data;
  }

  async function register(email, password, displayName) {
    const { data } = await authService.register({ email, password, displayName });
    tokenStorage.setTokens(data.accessToken, data.refreshToken);
    setUser(data.user);
    setProfile(null);
    return data;
  }

  async function logout() {
    try {
      await authService.logout(tokenStorage.getRefresh());
    } catch { /* ignore */ }
    tokenStorage.clearAll();
    setUser(null);
    setProfile(null);
  }

  const refreshProfile = useCallback(async () => {
    if (!tokenStorage.getAccess()) return;
    try {
      const { data } = await authService.getProfile();
      setProfile(data);
      setUser(u => u ? { ...u, displayName: data.displayName, photoUrl: data.photoUrl } : u);
    } catch { /* ignore */ }
  }, []);

  return (
    <AuthContext.Provider value={{ user, profile, loading, login, register, logout, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
