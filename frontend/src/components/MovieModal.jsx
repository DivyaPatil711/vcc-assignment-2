import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { moviesService, watchlistService, watchedService } from '../services/api';
import { useToast } from '../context/ToastContext';

export function MovieModal({ imdbId, onClose, onOpenReview }) {
  const qc = useQueryClient();
  const toast = useToast();

  const { data: movie, isLoading } = useQuery({
    queryKey: ['movie', imdbId],
    queryFn: () => moviesService.getById(imdbId).then(r => r.data),
    enabled: !!imdbId,
    staleTime: 1000 * 60 * 10,
  });

  const watchlistItems = qc.getQueryData(['watchlist'])?.items || [];
  const watchedItems = qc.getQueryData(['watched'])?.items || [];
  const inWatchlist = watchlistItems.some(x => x.imdbID === imdbId);
  const inWatched = watchedItems.some(x => x.imdbID === imdbId);

  const addToWatchlist = useMutation({
    mutationFn: () => watchlistService.add({
      imdbID: movie.imdbID,
      Title: movie.Title,
      Year: movie.Year,
      Type: movie.Type,
      Poster: movie.Poster,
      Genre: movie.Genre,
      imdbRating: movie.imdbRating,
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['watchlist'] });
      toast.success(`"${movie.Title}" added to watchlist 🎬`);
      onClose();
    },
    onError: (err) => {
      if (err.response?.status === 409) toast.info('Already in list');
      else toast.error(err.userMessage || 'Failed to add');
    },
  });

  const markWatched = useMutation({
    mutationFn: () => watchedService.add({
      imdbID: movie.imdbID,
      Title: movie.Title,
      Year: movie.Year,
      Type: movie.Type,
      Poster: movie.Poster,
      Genre: movie.Genre,
      imdbRating: movie.imdbRating,
      Plot: movie.Plot,
      Director: movie.Director,
      Actors: movie.Actors,
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['watchlist'] });
      qc.invalidateQueries({ queryKey: ['watched'] });
      toast.success('Marked as watched! ✅');
      onClose();
      setTimeout(() => onOpenReview?.(imdbId), 400);
    },
    onError: (err) => toast.error(err.userMessage || 'Failed'),
  });

  const removeFromWatchlist = useMutation({
    mutationFn: () => watchlistService.remove(imdbId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['watchlist'] });
      toast.info('Removed from watchlist');
      onClose();
    },
  });

  if (!imdbId) return null;

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <button className="modal-close" onClick={onClose}>✕</button>

        {isLoading ? (
          <div style={{ padding: 60, display: 'flex', justifyContent: 'center', gap: 12, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: 12 }}>
            <div className="loading-spinner"></div> Loading…
          </div>
        ) : movie ? (
          <>
            <div className="modal-hero">
              {movie.Poster && (
                <img className="modal-hero-bg" src={movie.Poster} alt="" />
              )}
              <div className="modal-hero-overlay">
                {movie.Poster ? (
                  <img className="modal-poster" src={movie.Poster} alt={movie.Title} />
                ) : (
                  <div className="modal-poster" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 40 }}>🎬</div>
                )}
                <div className="modal-title-block">
                  <div className="modal-title">{movie.Title}</div>
                  <div className="modal-meta">
                    <span>{movie.Year}</span>
                    {movie.Runtime && <><span>·</span><span>{movie.Runtime}</span></>}
                    <span className={`type-badge ${movie.Type === 'series' ? 'series' : 'movie'}`}>
                      {movie.Type === 'series' ? 'Series' : 'Movie'}
                    </span>
                    {movie.imdbRating && <span className="imdb-badge">IMDb {movie.imdbRating}</span>}
                    {movie.Rated && (
                      <span style={{ background: 'var(--bg3)', border: '1px solid var(--border-soft)', padding: '2px 7px', borderRadius: 4, fontFamily: 'var(--font-mono)', fontSize: 11 }}>
                        {movie.Rated}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="modal-body">
              {movie.Plot && (
                <div className="modal-section">
                  <div className="modal-label">Plot</div>
                  <div className="modal-text">{movie.Plot}</div>
                </div>
              )}

              {movie.Genre && (
                <div className="modal-section">
                  <div className="modal-label">Genres</div>
                  <div className="genre-tags">
                    {movie.Genre.split(', ').map(g => (
                      <span key={g} className="genre-tag">{g}</span>
                    ))}
                  </div>
                </div>
              )}

              {(movie.Director || movie.Actors) && (
                <div className="modal-section">
                  {movie.Director && movie.Director !== 'N/A' && (
                    <div style={{ marginBottom: 8 }}>
                      <div className="modal-label">Director</div>
                      <div className="modal-text">{movie.Director}</div>
                    </div>
                  )}
                  {movie.Actors && movie.Actors !== 'N/A' && (
                    <div>
                      <div className="modal-label">Cast</div>
                      <div className="modal-text">{movie.Actors}</div>
                    </div>
                  )}
                </div>
              )}

              {movie.Ratings?.length > 0 && (
                <div className="modal-section">
                  <div className="modal-label">Ratings</div>
                  <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                    {movie.Ratings.map(r => (
                      <div key={r.Source} style={{ background: 'var(--bg3)', border: '1px solid var(--border-soft)', borderRadius: 8, padding: '8px 14px', textAlign: 'center' }}>
                        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 14, fontWeight: 700, color: 'var(--gold)' }}>{r.Value}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{r.Source.replace('Internet Movie Database', 'IMDB')}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="modal-footer">
              {inWatched ? (
                <>
                  <button className="btn btn-outline" onClick={() => { onClose(); setTimeout(() => onOpenReview?.(imdbId), 100); }}>
                    ✏ Edit Review
                  </button>
                  <span style={{ color: 'var(--green)', fontSize: 14, alignSelf: 'center', fontFamily: 'var(--font-mono)' }}>
                    ✓ Already Watched
                  </span>
                </>
              ) : inWatchlist ? (
                <>
                  <button
                    className="btn btn-gold"
                    onClick={() => markWatched.mutate()}
                    disabled={markWatched.isPending}
                  >
                    {markWatched.isPending ? '…' : '✓ Mark as Watched'}
                  </button>
                  <button
                    className="btn btn-danger"
                    onClick={() => removeFromWatchlist.mutate()}
                    disabled={removeFromWatchlist.isPending}
                  >
                    × Remove from Watchlist
                  </button>
                </>
              ) : (
                <>
                  <button
                    className="btn btn-gold"
                    onClick={() => addToWatchlist.mutate()}
                    disabled={addToWatchlist.isPending}
                  >
                    {addToWatchlist.isPending ? '…' : '+ Add to Watchlist'}
                  </button>
                  <button
                    className="btn btn-outline"
                    onClick={() => markWatched.mutate()}
                    disabled={markWatched.isPending}
                  >
                    ✓ Mark as Watched
                  </button>
                </>
              )}
            </div>
          </>
        ) : (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>
            Failed to load movie details
          </div>
        )}
      </div>
    </div>
  );
}
