import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { moviesService } from '../services/api';
import { MovieCard } from '../components/MovieCard';
import { MovieModal } from '../components/MovieModal';
import { ReviewModal } from '../components/ReviewModal';

export default function Search() {
  const [query, setQuery] = useState('');
  const [submitted, setSubmitted] = useState('');
  const [type, setType] = useState('');
  const [page, setPage] = useState(1);
  const [detailId, setDetailId] = useState(null);
  const [reviewId, setReviewId] = useState(null);
  const [reviewData, setReviewData] = useState({});

  const { data, isFetching, isError } = useQuery({
    queryKey: ['search', submitted, type, page],
    queryFn: () => moviesService.search(submitted, type, page).then(r => r.data),
    enabled: !!submitted,
    keepPreviousData: true,
  });

  function handleSearch(e) {
    e?.preventDefault();
    if (!query.trim()) return;
    setSubmitted(query.trim());
    setPage(1);
  }

  function openReview(id) {
    const all = [...(data?.results || [])];
    const m = all.find(x => x.imdbID === id);
    setReviewData({ id, title: m?.Title, year: m?.Year, type: m?.Type });
    setReviewId(id);
  }

  return (
    <>
      {/* Search bar */}
      <form onSubmit={handleSearch} style={{ display: 'flex', gap: 10, marginBottom: 32, flexWrap: 'wrap' }}>
        <div className="search-bar" style={{ flex: 1, minWidth: 240 }}>
          <input
            type="text"
            className="search-input"
            placeholder="Search movies, series, actors…"
            value={query}
            onChange={e => setQuery(e.target.value)}
            autoFocus
          />
          <button type="submit" className="search-submit">⌕</button>
        </div>
        <select
          className="search-type-select"
          value={type}
          onChange={e => { setType(e.target.value); setPage(1); }}
        >
          <option value="">All Types</option>
          <option value="movie">Movies</option>
          <option value="series">Series</option>
        </select>
        <button type="submit" className="btn btn-gold">Search</button>
      </form>

      {/* Results */}
      {!submitted ? (
        <div className="empty-state">
          <div className="empty-icon">🎞️</div>
          <div className="empty-title">What would you like to watch?</div>
          <div className="empty-desc">Search for movies or series by title, actor, or keyword.</div>
        </div>
      ) : isFetching && !data ? (
        <div style={{ padding: 60, display: 'flex', justifyContent: 'center', gap: 12, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: 12 }}>
          <div className="loading-spinner"></div> Searching…
        </div>
      ) : isError ? (
        <div className="empty-state">
          <div className="empty-icon">⚠️</div>
          <div className="empty-title">Search failed</div>
          <div className="empty-desc">Check your API configuration in Settings.</div>
        </div>
      ) : (
        <>
          {data?.results?.length > 0 ? (
            <>
              <div className="search-info">
                {data.total ? `${data.total} results for "${submitted}"` : `Results for "${submitted}"`}
                {isFetching && ' (updating…)'}
              </div>
              <div className="movie-grid">
                {data.results.map(m => (
                  <MovieCard
                    key={m.imdbID}
                    movie={m}
                    onOpenDetail={setDetailId}
                  />
                ))}
              </div>
              {/* Pagination */}
              {data.totalPages > 1 && (
                <div style={{ display: 'flex', justifyContent: 'center', gap: 12, marginTop: 32, flexWrap: 'wrap' }}>
                  <button
                    className="btn btn-outline"
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    disabled={page === 1}
                  >
                    ← Previous
                  </button>
                  <span style={{ alignSelf: 'center', fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-muted)' }}>
                    Page {page} of {data.totalPages}
                  </span>
                  <button
                    className="btn btn-outline"
                    onClick={() => setPage(p => p + 1)}
                    disabled={page >= data.totalPages}
                  >
                    Next →
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="empty-state">
              <div className="empty-icon">🔎</div>
              <div className="empty-title">No results for "{submitted}"</div>
              <div className="empty-desc">Try a different title or check your OMDB API key in Settings.</div>
            </div>
          )}
        </>
      )}

      {detailId && (
        <MovieModal
          imdbId={detailId}
          onClose={() => setDetailId(null)}
          onOpenReview={(id) => { setDetailId(null); setReviewId(id); }}
        />
      )}

      {reviewId && (
        <ReviewModal
          imdbId={reviewId}
          movieTitle={reviewData.title}
          movieYear={reviewData.year}
          movieType={reviewData.type}
          onClose={() => setReviewId(null)}
        />
      )}
    </>
  );
}
