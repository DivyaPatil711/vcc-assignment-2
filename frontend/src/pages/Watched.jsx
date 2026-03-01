import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { watchedService } from '../services/api';
import { MovieModal } from '../components/MovieModal';
import { ReviewModal } from '../components/ReviewModal';
import { useToast } from '../context/ToastContext';

function Stars({ rating, size = 14 }) {
  return (
    <div className="star-display">
      {[1, 2, 3, 4, 5].map(i => (
        <span key={i} className={`star-icon ${i <= rating ? 'filled' : 'empty'}`} style={{ fontSize: size }}>★</span>
      ))}
    </div>
  );
}

export default function Watched() {
  const qc    = useQueryClient();
  const toast = useToast();
  const [detailId,   setDetailId]   = useState(null);
  const [reviewId,   setReviewId]   = useState(null);
  const [reviewData, setReviewData] = useState({});
  const [filter,     setFilter]     = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [sortBy,     setSortBy]     = useState('watchedAt');

  const { data, isLoading } = useQuery({
    queryKey: ['watched', sortBy],
    queryFn:  () => watchedService.getAll({ sortBy, order: 'desc' }).then(r => r.data),
  });

  const removeWatched = useMutation({
    mutationFn: (id) => watchedService.remove(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['watched'] });
      qc.invalidateQueries({ queryKey: ['stats']   });
      toast.info('Removed from watched list');
    },
    onError: () => toast.error('Failed to remove'),
  });

  function openReview(m) {
    setReviewData({ id: m.imdbID, title: m.Title, year: m.Year, type: m.Type });
    setReviewId(m.imdbID);
  }

  // Backend now returns OMDB-style uppercase fields after normalization:
  // Title, Poster, Year, Type, Genre, imdbID, imdbRating, rating, review, watchedAt
  const items = data?.items || [];

  const filtered = items.filter(m => {
    const title      = m.Title || '';           // guard against null
    const matchTitle = !filter     || title.toLowerCase().includes(filter.toLowerCase());
    const matchType  = !typeFilter || (m.Type || '').toLowerCase() === typeFilter;
    return matchTitle && matchType;
  });

  return (
    <>
      <div className="section-header">
        <div className="section-title">Watched</div>
        <div className="section-count">{items.length} titles</div>
      </div>

      {items.length > 0 && (
        <div style={{ display: 'flex', gap: 10, marginBottom: 24, flexWrap: 'wrap' }}>
          <input
            type="text" className="search-input" style={{ maxWidth: 260 }}
            placeholder="Filter titles…" value={filter}
            onChange={e => setFilter(e.target.value)}
          />
          <select className="search-type-select" value={typeFilter} onChange={e => setTypeFilter(e.target.value)}>
            <option value="">All Types</option>
            <option value="movie">Movies</option>
            <option value="series">Series</option>
          </select>
          <select className="search-type-select" value={sortBy} onChange={e => setSortBy(e.target.value)}>
            <option value="watchedAt">Recent First</option>
            <option value="title">By Title</option>
            <option value="rating">By My Rating</option>
            <option value="imdbRating">By IMDB Rating</option>
          </select>
        </div>
      )}

      {isLoading ? (
        <div style={{ padding: 60, display: 'flex', justifyContent: 'center', gap: 12, color: 'var(--text-muted)' }}>
          <div className="loading-spinner"></div>
        </div>
      ) : items.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">🎭</div>
          <div className="empty-title">Nothing watched yet</div>
          <div className="empty-desc">Mark movies from your watchlist as watched and leave reviews!</div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">🔍</div>
          <div className="empty-title">No matches</div>
        </div>
      ) : (
        <div>
          {filtered.map(m => {
            const hasPoster = m.Poster && m.Poster !== 'N/A';
            const dateStr   = m.watchedAt
              ? new Date(m.watchedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
              : '';
            const typeLabel = (m.Type || '').toLowerCase() === 'series' ? 'Series' : 'Movie';
            const genres    = m.Genre ? m.Genre.split(', ').slice(0, 2).join(', ') : '';

            return (
              <div key={m.imdbID} className="watched-card">

                {/* Poster */}
                {hasPoster ? (
                  <img
                    className="watched-poster" src={m.Poster} alt={m.Title}
                    loading="lazy"
                    onError={e => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'flex'; }}
                  />
                ) : null}
                <div
                  className="watched-poster"
                  style={{ display: hasPoster ? 'none' : 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24, flexShrink: 0 }}
                >
                  🎬
                </div>

                {/* Info */}
                <div className="watched-info">
                  <div className="watched-title">{m.Title || '(No title)'}</div>
                  <div className="watched-meta">
                    {m.Year && <span>{m.Year}</span>}
                    <span className={`type-badge ${(m.Type||'').toLowerCase() === 'series' ? 'series' : 'movie'}`}>
                      {typeLabel}
                    </span>
                    {genres    && <span>{genres}</span>}
                    {dateStr   && <span>Watched {dateStr}</span>}
                    {m.imdbRating && <span className="imdb-badge">IMDb {m.imdbRating}</span>}
                  </div>

                  {m.rating > 0 && <Stars rating={m.rating} />}

                  {m.review ? (
                    <div className="watched-review">"{m.review}"</div>
                  ) : (
                    <div style={{ color: 'var(--text-muted)', fontSize: 13, fontStyle: 'italic', marginTop: 6 }}>
                      No review yet.
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                    <button className="btn btn-outline btn-sm" onClick={() => openReview(m)}>
                      ✏ {m.review ? 'Edit' : 'Add'} Review
                    </button>
                    <button className="btn btn-ghost btn-sm" onClick={() => setDetailId(m.imdbID)}>
                      Details
                    </button>
                    <button
                      className="btn btn-danger btn-sm"
                      onClick={() => removeWatched.mutate(m.imdbID)}
                      disabled={removeWatched.isPending}
                    >
                      × Remove
                    </button>
                  </div>
                </div>

              </div>
            );
          })}
        </div>
      )}

      {detailId && (
        <MovieModal
          imdbId={detailId}
          onClose={() => setDetailId(null)}
          onOpenReview={(id) => {
            setDetailId(null);
            const m = items.find(x => x.imdbID === id);
            if (m) openReview(m);
          }}
        />
      )}

      {reviewId && (
        <ReviewModal
          imdbId={reviewId}
          movieTitle={reviewData.title}
          movieYear={reviewData.year}
          movieType={reviewData.type}
          onClose={() => { setReviewId(null); qc.invalidateQueries({ queryKey: ['watched'] }); }}
        />
      )}
    </>
  );
}
