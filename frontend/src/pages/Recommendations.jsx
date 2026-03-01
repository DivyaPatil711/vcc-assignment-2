import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { aiService, moviesService, watchlistService } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { MovieModal } from '../components/MovieModal';
import { ReviewModal } from '../components/ReviewModal';

export default function Recommendations() {
  const { profile } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const [recs, setRecs] = useState([]);
  const [detailId, setDetailId] = useState(null);
  const [reviewId, setReviewId] = useState(null);
  const [reviewData, setReviewData] = useState({});

  const generate = useMutation({
    mutationFn: async () => {
      const { data } = await aiService.getRecommendations();
      // Enrich each rec with OMDB data
      const enriched = await Promise.allSettled(
        data.recommendations.map(async (rec) => {
          try {
            const { data: movie } = await moviesService.getByTitle(rec.title, rec.year);
            return { ...rec, movie };
          } catch {
            return { ...rec, movie: null };
          }
        })
      );
      return enriched.map(r => r.status === 'fulfilled' ? r.value : r.reason);
    },
    onSuccess: (data) => {
      setRecs(data);
      toast.ai(`${data.length} recommendations ready ✨`);
    },
    onError: (err) => {
      toast.error(err.userMessage || 'Failed to get recommendations');
    },
  });

  const addToWatchlist = useMutation({
    mutationFn: (movie) => watchlistService.add(movie),
    onSuccess: (_, movie) => {
      qc.invalidateQueries({ queryKey: ['watchlist'] });
      toast.success(`"${movie.Title}" added to watchlist 🎬`);
    },
    onError: (err) => {
      if (err.response?.status === 409) toast.info('Already in watchlist');
      else toast.error('Failed to add');
    },
  });

  const hasTaste = !!profile?.tasteProfile;

  return (
    <>
      <div className="ai-panel">
        <div className="ai-header">
          <div className="ai-pulse"></div>
          <div className="ai-label">Ollama AI · Personalized Recommendations</div>
        </div>
        <div className="ai-title">Curated For You</div>
        <p style={{ color: 'var(--text-dim)', fontSize: 15, marginBottom: 20, lineHeight: 1.6 }}>
          {hasTaste
            ? 'AI-powered picks based on your taste profile, reviews, and what you haven\'t watched yet.'
            : 'Generate your Taste Profile first for highly personalized recommendations. Or get general picks now.'}
        </p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            className="btn btn-gold btn-lg"
            onClick={() => generate.mutate()}
            disabled={generate.isPending}
          >
            {generate.isPending ? (
              <><div className="loading-spinner loading-spinner-purple" style={{ width: 16, height: 16 }}></div> Generating…</>
            ) : recs.length > 0 ? '🔄 Refresh Picks' : '✨ Get Recommendations'}
          </button>
        </div>
      </div>

      {generate.isPending && (
        <div style={{ padding: '20px 0', display: 'flex', gap: 12, alignItems: 'center', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: 12 }}>
          <div className="loading-spinner loading-spinner-purple"></div>
          Crafting your personalized list… (this may take a moment)
        </div>
      )}

      {recs.length > 0 && !generate.isPending && (
        <div>
          {recs.map((rec, i) => {
            const m = rec.movie;
            return (
              <div key={i} className="rec-card">
                {m?.Poster ? (
                  <img className="rec-poster" src={m.Poster} alt={m.Title} loading="lazy" onError={e => e.target.style.display = 'none'} />
                ) : (
                  <div className="rec-poster" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}>🎬</div>
                )}
                <div className="rec-info">
                  <div className="rec-title">{m?.Title || rec.title}</div>
                  <div className="rec-meta">
                    {m?.Year || rec.year}
                    {' · '}
                    {rec.type === 'series' ? 'Series' : 'Movie'}
                    {m?.Genre && ` · ${m.Genre.split(', ').slice(0, 2).join(', ')}`}
                    {m?.imdbRating && <> · <span className="imdb-badge" style={{ marginLeft: 2 }}>IMDb {m.imdbRating}</span></>}
                  </div>
                  {rec.reason && <div className="rec-reason">✦ {rec.reason}</div>}
                  <div className="rec-actions">
                    {m?.imdbID && (
                      <>
                        <button
                          className="btn btn-gold btn-sm"
                          onClick={() => addToWatchlist.mutate({
                            imdbID: m.imdbID,
                            Title: m.Title,
                            Year: m.Year,
                            Type: m.Type,
                            Poster: m.Poster,
                            Genre: m.Genre,
                            imdbRating: m.imdbRating,
                          })}
                        >
                          + Watchlist
                        </button>
                        <button className="btn btn-outline btn-sm" onClick={() => setDetailId(m.imdbID)}>
                          Details
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {recs.length === 0 && !generate.isPending && (
        <div className="empty-state">
          <div className="empty-icon">⭐</div>
          <div className="empty-title">Your personalized picks await</div>
          <div className="empty-desc">Hit the button above to generate AI recommendations just for you.</div>
        </div>
      )}

      {detailId && (
        <MovieModal
          imdbId={detailId}
          onClose={() => setDetailId(null)}
          onOpenReview={(id) => {
            setDetailId(null);
            const m = recs.find(r => r.movie?.imdbID === id)?.movie;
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
          onClose={() => setReviewId(null)}
        />
      )}
    </>
  );
}
