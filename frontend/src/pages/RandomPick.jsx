import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { aiService, watchlistService, moviesService } from '../services/api';
import { useToast } from '../context/ToastContext';
import { MovieModal } from '../components/MovieModal';

export default function RandomPick() {
  const toast = useToast();
  const qc = useQueryClient();
  const [filters, setFilters] = useState({ type: '', source: 'watchlist', minRating: '', yearFrom: '', yearTo: '', mood: '' });
  const [result, setResult] = useState(null);
  const [detailId, setDetailId] = useState(null);

  const { data: watchlistData } = useQuery({
    queryKey: ['watchlist'],
    queryFn: () => watchlistService.getAll().then(r => r.data),
  });

  const pickFromWatchlist = () => {
    let pool = watchlistData?.items || [];
    if (filters.type) pool = pool.filter(m => m.Type === filters.type);
    if (filters.yearFrom) pool = pool.filter(m => parseInt(m.Year) >= parseInt(filters.yearFrom));
    if (filters.yearTo) pool = pool.filter(m => parseInt(m.Year) <= parseInt(filters.yearTo));
    if (filters.minRating) pool = pool.filter(m => parseFloat(m.imdbRating) >= parseFloat(filters.minRating));
    if (!pool.length) { toast.warning('No items match your filters in the watchlist'); return null; }
    return pool[Math.floor(Math.random() * pool.length)];
  };

  const aiPick = useMutation({
    mutationFn: () => aiService.randomPick(filters),
    onSuccess: async ({ data }) => {
      const sug = data.suggestion;
      if (!sug?.title) { toast.error('AI could not suggest a title'); return; }
      // Try to enrich with OMDB
      let movie = null;
      try {
        const r = await moviesService.getByTitle(sug.title, sug.year);
        movie = r.data;
      } catch {}
      setResult({
        title: sug.title,
        year: sug.year,
        type: sug.type,
        genre: sug.genre,
        reason: sug.reason,
        imdbID: movie?.imdbID,
        Poster: movie?.Poster,
        imdbRating: movie?.imdbRating,
        Plot: movie?.Plot,
        source: 'ai',
      });
    },
    onError: (err) => toast.error(err.userMessage || 'AI pick failed'),
  });

  function handlePick() {
    if (filters.source === 'watchlist') {
      const m = pickFromWatchlist();
      if (m) setResult({ ...m, source: 'watchlist', reason: null });
    } else {
      aiPick.mutate();
    }
  }

  const addToWatchlist = useMutation({
    mutationFn: () => watchlistService.add({
      imdbID: result.imdbID,
      Title: result.Title || result.title,
      Year: result.Year || result.year,
      Type: result.Type || result.type,
      Poster: result.Poster,
      imdbRating: result.imdbRating,
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['watchlist'] });
      toast.success('Added to watchlist 🎬');
    },
    onError: (err) => {
      if (err.response?.status === 409) toast.info('Already in watchlist');
      else toast.error('Failed to add');
    },
  });

  const isLoading = aiPick.isPending;
  const title = result?.Title || result?.title || '';
  const year = result?.Year || result?.year || '';
  const type = result?.Type || result?.type || '';
  const poster = result?.Poster;
  const reason = result?.reason;
  const genre = result?.Genre || result?.genre || '';
  const imdbRating = result?.imdbRating;

  return (
    <>
      <div style={{ background: 'var(--bg2)', border: '1px solid var(--border-soft)', borderRadius: 'var(--radius)', padding: 32, marginBottom: 24 }}>
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          <div style={{ fontSize: 52, marginBottom: 12 }}>🎲</div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 700, marginBottom: 8 }}>Random Pick</div>
          <p style={{ color: 'var(--text-dim)', fontSize: 16 }}>Set your filters and let fate decide what to watch tonight.</p>
        </div>

        <div className="filters-grid">
          <div className="form-group">
            <div className="form-label">Source</div>
            <select className="form-select" value={filters.source} onChange={e => setFilters(f => ({ ...f, source: e.target.value }))}>
              <option value="watchlist">From My Watchlist</option>
              <option value="ai">AI Suggestion</option>
            </select>
          </div>
          <div className="form-group">
            <div className="form-label">Type</div>
            <select className="form-select" value={filters.type} onChange={e => setFilters(f => ({ ...f, type: e.target.value }))}>
              <option value="">Any Type</option>
              <option value="movie">Movies Only</option>
              <option value="series">Series Only</option>
            </select>
          </div>
          <div className="form-group">
            <div className="form-label">Min IMDB Rating</div>
            <input type="number" className="form-input" placeholder="e.g. 7.5" min="0" max="10" step="0.5" value={filters.minRating} onChange={e => setFilters(f => ({ ...f, minRating: e.target.value }))} />
          </div>
          <div className="form-group">
            <div className="form-label">Year From</div>
            <input type="number" className="form-input" placeholder="e.g. 2000" min="1900" max="2025" value={filters.yearFrom} onChange={e => setFilters(f => ({ ...f, yearFrom: e.target.value }))} />
          </div>
          <div className="form-group">
            <div className="form-label">Year To</div>
            <input type="number" className="form-input" placeholder="e.g. 2024" min="1900" max="2025" value={filters.yearTo} onChange={e => setFilters(f => ({ ...f, yearTo: e.target.value }))} />
          </div>
          {filters.source === 'ai' && (
            <div className="form-group">
              <div className="form-label">Mood / Theme</div>
              <input type="text" className="form-input" placeholder="e.g. Mind-bending" value={filters.mood} onChange={e => setFilters(f => ({ ...f, mood: e.target.value }))} />
            </div>
          )}
        </div>

        <div style={{ textAlign: 'center' }}>
          <button
            className="btn btn-gold btn-lg"
            style={{ padding: '14px 40px', fontSize: 17 }}
            onClick={handlePick}
            disabled={isLoading}
          >
            {isLoading ? (
              <><div className="loading-spinner" style={{ borderTopColor: '#07070e', width: 18, height: 18 }}></div> Picking…</>
            ) : '🎲 Pick Something!'}
          </button>
        </div>
      </div>

      {result && (
        <div className="random-result">
          {poster ? (
            <img className="random-poster" src={poster} alt={title} onError={e => e.target.style.display = 'none'} />
          ) : (
            <div className="random-poster" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 32 }}>🎬</div>
          )}
          <div style={{ flex: 1 }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: 3, color: 'var(--gold)', marginBottom: 10 }}>
              {result.source === 'ai' ? '✦ AI SUGGESTION' : '✦ FROM YOUR WATCHLIST'}
            </div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 900, marginBottom: 8 }}>{title}</div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 14, color: 'var(--text-dim)', fontSize: 14 }}>
              {year && <span>{year}</span>}
              {type && <><span>·</span><span className={`type-badge ${type === 'series' ? 'series' : 'movie'}`}>{type === 'series' ? 'Series' : 'Movie'}</span></>}
              {genre && <><span>·</span><span>{genre}</span></>}
              {imdbRating && <><span>·</span><span className="imdb-badge">IMDb {imdbRating}</span></>}
            </div>
            {reason && (
              <p style={{ fontSize: 15, color: '#a78bfa', fontStyle: 'italic', marginBottom: 16, lineHeight: 1.6 }}>
                ✦ {reason}
              </p>
            )}
            {!reason && result.Plot && (
              <p style={{ fontSize: 15, color: 'var(--text-dim)', marginBottom: 16, lineHeight: 1.6 }}>
                {result.Plot}
              </p>
            )}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {result.imdbID && (
                <button
                  className="btn btn-gold"
                  onClick={() => addToWatchlist.mutate()}
                  disabled={addToWatchlist.isPending}
                >
                  + Add to Watchlist
                </button>
              )}
              {result.imdbID && (
                <button className="btn btn-outline" onClick={() => setDetailId(result.imdbID)}>Details</button>
              )}
              <button className="btn btn-ghost" onClick={handlePick} disabled={isLoading}>
                Try Another 🎲
              </button>
            </div>
          </div>
        </div>
      )}

      {detailId && (
        <MovieModal imdbId={detailId} onClose={() => setDetailId(null)} />
      )}
    </>
  );
}
