import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { watchlistService, watchedService } from '../services/api';
import { MovieModal } from '../components/MovieModal';
import { ReviewModal } from '../components/ReviewModal';
import { useToast } from '../context/ToastContext';

export default function Watchlist() {
  const qc    = useQueryClient();
  const toast = useToast();
  const [detailId,   setDetailId]   = useState(null);
  const [reviewId,   setReviewId]   = useState(null);
  const [reviewData, setReviewData] = useState({});
  const [filter,     setFilter]     = useState('');
  const [typeFilter, setTypeFilter] = useState('');

  const { data: wlData, isLoading } = useQuery({
    queryKey: ['watchlist'],
    queryFn:  () => watchlistService.getAll().then(r => r.data),
  });

  const { data: statsData } = useQuery({
    queryKey: ['stats'],
    queryFn:  () => watchedService.getStats().then(r => r.data),
  });

  const markWatched = useMutation({
    mutationFn: (movie) => watchedService.add(movie),
    onSuccess: (_, movie) => {
      qc.invalidateQueries({ queryKey: ['watchlist'] });
      qc.invalidateQueries({ queryKey: ['watched']   });
      qc.invalidateQueries({ queryKey: ['stats']     });
      toast.success(`"${movie.Title}" marked as watched! ✅`);
      // Open review modal immediately
      setReviewData({ id: movie.imdbID, title: movie.Title, year: movie.Year, type: movie.Type });
      setReviewId(movie.imdbID);
    },
    onError: () => toast.error('Failed to mark as watched'),
  });

  const removeFromList = useMutation({
    mutationFn: (imdbID) => watchlistService.remove(imdbID),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['watchlist'] });
      qc.invalidateQueries({ queryKey: ['stats']     });
      toast.info('Removed from watchlist');
    },
    onError: () => toast.error('Failed to remove'),
  });

  // Backend returns OMDB-style keys after normalization:
  // imdbID, Title, Year, Type, Poster, Genre, imdbRating, addedAt
  const items = wlData?.items || [];

  const filtered = items.filter(m => {
    const title      = m.Title || '';
    const matchTitle = !filter     || title.toLowerCase().includes(filter.toLowerCase());
    const matchType  = !typeFilter || (m.Type || '').toLowerCase() === typeFilter;
    return matchTitle && matchType;
  });

  const stats = {
    total:   items.length,
    movies:  items.filter(m => (m.Type || '').toLowerCase() === 'movie').length,
    series:  items.filter(m => (m.Type || '').toLowerCase() === 'series').length,
    watched: statsData?.watchedCount || 0,
  };

  return (
    <>
      {/* Stats row */}
      <div className="stats-grid">
        {[
          { num: stats.total,   label: 'To Watch'      },
          { num: stats.movies,  label: 'Movies'        },
          { num: stats.series,  label: 'Series'        },
          { num: stats.watched, label: 'Watched Total' },
        ].map(({ num, label }) => (
          <div key={label} className="stat-card">
            <div className="stat-number">{num}</div>
            <div className="stat-label">{label}</div>
          </div>
        ))}
      </div>

      {/* Header */}
      <div className="section-header">
        <div className="section-title">Watchlist</div>
        <div className="section-count">{filtered.length} titles</div>
      </div>

      {/* Filters (only show when there are enough items) */}
      {items.length > 3 && (
        <div style={{ display: 'flex', gap: 10, marginBottom: 24, flexWrap: 'wrap' }}>
          <input
            type="text" className="search-input" style={{ maxWidth: 280 }}
            placeholder="Filter titles…" value={filter}
            onChange={e => setFilter(e.target.value)}
          />
          <select className="search-type-select" value={typeFilter} onChange={e => setTypeFilter(e.target.value)}>
            <option value="">All Types</option>
            <option value="movie">Movies</option>
            <option value="series">Series</option>
          </select>
        </div>
      )}

      {/* Content */}
      {isLoading ? (
        <div style={{ padding: 60, display: 'flex', justifyContent: 'center' }}>
          <div className="loading-spinner"></div>
        </div>
      ) : items.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">📋</div>
          <div className="empty-title">Your watchlist is empty</div>
          <div className="empty-desc">Search for movies or series and add them to your watchlist.</div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">🔍</div>
          <div className="empty-title">No matches</div>
          <div className="empty-desc">Try adjusting your filters.</div>
        </div>
      ) : (
        <div className="movie-grid">
          {filtered.map(m => {
            const hasPoster  = m.Poster && m.Poster !== 'N/A';
            const typeLabel  = (m.Type || '').toLowerCase() === 'series' ? 'Series' : 'Movie';
            const typeClass  = (m.Type || '').toLowerCase() === 'series' ? 'series' : 'movie';

            return (
              <div key={m.imdbID} className="movie-card">

                {/* Poster area */}
                <div style={{ position: 'relative' }}>
                  {hasPoster ? (
                    <img
                      className="card-poster" src={m.Poster} alt={m.Title} loading="lazy"
                      onError={e => {
                        e.target.style.display = 'none';
                        e.target.nextSibling.style.display = 'flex';
                      }}
                    />
                  ) : null}
                  <div
                    className="card-poster-placeholder"
                    style={{ display: hasPoster ? 'none' : 'flex' }}
                  >
                    🎬<span>{m.Title}</span>
                  </div>
                </div>

                {/* Card body */}
                <div className="card-body">
                  <div className="card-title">{m.Title || '(No title)'}</div>
                  <div className="card-meta">
                    {m.Year && <span className="card-year">{m.Year}</span>}
                    <span className={`type-badge ${typeClass}`}>{typeLabel}</span>
                    {m.imdbRating && <span className="imdb-badge">{m.imdbRating}</span>}
                  </div>
                  {m.Genre && (
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 6 }}>
                      {m.Genre.split(', ').slice(0, 2).join(', ')}
                    </div>
                  )}

                  <div className="card-actions">
                    <button
                      className="btn btn-gold btn-sm"
                      onClick={() => markWatched.mutate(m)}
                      disabled={markWatched.isPending}
                    >
                      ✓ Watched
                    </button>
                    <button className="btn btn-ghost btn-sm" onClick={() => setDetailId(m.imdbID)}>
                      Info
                    </button>
                    <button
                      className="btn btn-danger btn-sm"
                      title="Remove from watchlist"
                      style={{ marginLeft: 'auto' }}
                      onClick={() => removeFromList.mutate(m.imdbID)}
                      disabled={removeFromList.isPending}
                    >
                      ×
                    </button>
                  </div>
                </div>

              </div>
            );
          })}
        </div>
      )}

      {/* Modals */}
      {detailId && (
        <MovieModal
          imdbId={detailId}
          onClose={() => setDetailId(null)}
          onOpenReview={(id) => {
            setDetailId(null);
            const m = items.find(x => x.imdbID === id);
            if (m) {
              setReviewData({ id, title: m.Title, year: m.Year, type: m.Type });
              setReviewId(id);
            }
          }}
        />
      )}

      {reviewId && (
        <ReviewModal
          imdbId={reviewId}
          movieTitle={reviewData.title}
          movieYear={reviewData.year}
          movieType={reviewData.type}
          onClose={() => {
            setReviewId(null);
            qc.invalidateQueries({ queryKey: ['watched'] });
          }}
        />
      )}
    </>
  );
}
