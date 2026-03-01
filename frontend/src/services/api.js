import axios from 'axios';

const api = axios.create({
  baseURL: `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api`,
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
});

// ── Token helpers ──────────────────────────────────────────
export const tokenStorage = {
  getAccess:      () => localStorage.getItem('cv_access_token'),
  getRefresh:     () => localStorage.getItem('cv_refresh_token'),
  setTokens: (access, refresh) => {
    localStorage.setItem('cv_access_token',  access);
    if (refresh) localStorage.setItem('cv_refresh_token', refresh);
  },
  clearAll: () => {
    localStorage.removeItem('cv_access_token');
    localStorage.removeItem('cv_refresh_token');
    localStorage.removeItem('cv_user');
  },
};

// ── Attach token to every request ─────────────────────────
api.interceptors.request.use(config => {
  const token = tokenStorage.getAccess();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// ── Auto-refresh on 401 TOKEN_EXPIRED ─────────────────────
let refreshing = false;
let refreshQueue = [];

api.interceptors.response.use(
  res => res,
  async error => {
    const original = error.config;
    const code     = error.response?.data?.code;

    if (error.response?.status === 401 && code === 'TOKEN_EXPIRED' && !original._retry) {
      original._retry = true;

      if (refreshing) {
        // Queue this request until refresh is done
        return new Promise((resolve, reject) => {
          refreshQueue.push({ resolve, reject });
        }).then(() => api(original));
      }

      refreshing = true;
      try {
        const refreshToken = tokenStorage.getRefresh();
        if (!refreshToken) throw new Error('No refresh token');

        const { data } = await axios.post(
          `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/auth/refresh`,
          { refreshToken }
        );

        tokenStorage.setTokens(data.accessToken, data.refreshToken);
        refreshQueue.forEach(p => p.resolve());
        refreshQueue = [];
        return api(original);
      } catch {
        tokenStorage.clearAll();
        refreshQueue.forEach(p => p.reject());
        refreshQueue = [];
        window.location.href = '/login';
        return Promise.reject(error);
      } finally {
        refreshing = false;
      }
    }

    error.userMessage =
      error.response?.data?.message ||
      error.response?.data?.error   ||
      error.message || 'An error occurred';

    return Promise.reject(error);
  }
);

export default api;

// ── Typed service helpers ──────────────────────────────────
export const authService = {
  register:    (data)         => api.post('/auth/register', data),
  login:       (data)         => api.post('/auth/login', data),
  logout:      (refreshToken) => api.post('/auth/logout', { refreshToken }),
  refresh:     (refreshToken) => api.post('/auth/refresh', { refreshToken }),
  getProfile:  ()             => api.get('/auth/profile'),
  updateProfile: (data)       => api.put('/auth/profile', data),
  changePassword: (data)      => api.put('/auth/change-password', data),
  deleteAccount: ()           => api.delete('/auth/account'),
};

export const moviesService = {
  search:     (q, type = '', page = 1) => api.get('/movies/search', { params: { q, type, page } }),
  getById:    (imdbId)                 => api.get(`/movies/${imdbId}`),
  getByTitle: (title, year = '')       => api.get(`/movies/title/${encodeURIComponent(title)}`, { params: { year } }),
};

export const watchlistService = {
  getAll:  ()       => api.get('/watchlist'),
  add:     (movie)  => api.post('/watchlist', movie),
  remove:  (imdbId) => api.delete(`/watchlist/${imdbId}`),
  check:   (imdbId) => api.get(`/watchlist/check/${imdbId}`),
};

export const watchedService = {
  getAll:   (params = {}) => api.get('/watched', { params }),
  add:      (movie)       => api.post('/watched', movie),
  remove:   (imdbId)      => api.delete(`/watched/${imdbId}`),
  getStats: ()            => api.get('/watched/stats'),
};

export const reviewsService = {
  get:    (imdbId)       => api.get(`/reviews/${imdbId}`),
  update: (imdbId, data) => api.put(`/reviews/${imdbId}`, data),
  delete: (imdbId)       => api.delete(`/reviews/${imdbId}`),
};

export const aiService = {
  analyzeTaste:       ()        => api.post('/ai/analyze-taste',    {}, { timeout: 120000 }),
  getRecommendations: ()        => api.post('/ai/recommendations',  {}, { timeout: 120000 }),
  randomPick:         (filters) => api.post('/ai/random-pick', { filters }, { timeout: 60000 }),
  getStatus:          ()        => api.get('/ai/status'),
};
