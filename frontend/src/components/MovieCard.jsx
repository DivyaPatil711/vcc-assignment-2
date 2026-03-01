import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { watchlistService, watchedService } from '../services/api';
import { useToast } from '../context/ToastContext';

export function MovieCard({ movie, onOpenDetail, showActions = true }) {
  const qc = useQueryClient();
  const toast = useToast();

  const watchlistItems = qc.getQueryData(['watchlist'])?.items || [];
  const watchedItems = qc.getQueryData(['watched'])?.items || [];
  const inWatchlist = watchlistItems.some(x => x.imdbID === movie.imdbID);
  const inWatched = watchedItems.some(x => x.imdbID === movie.imdbID);

  const addWatchlist = useMutation({
    mutationFn: () => watchlistService.add(movie),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['watchlist'] });
      toast.success(`"${movie.Title}" added to watchlist 🎬`);
    },
    onError: (err) => {
      if (err.response?.status === 409) toast.info('Already in watchlist');
      else toast.error(err.userMessage || 'Failed to add');
    },
  });

  const removeWatchlist = useMutation({
    mutationFn: () => watchlistService.remove(movie.imdbID),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['watchlist'] });
      toast.info(`"${movie.Title}" removed`);
    },
    onError: () => toast.error('Failed to remove'),
  });

  const posterSrc = movie.Poster && movie.Poster !== 'N/A' ? movie.Poster : null;
  const typeClass = movie.Type === 'series' ? 'series' : 'movie';

  return (
    <div className="movie-card">
      <div style={{ position: 'relative' }}>
        {posterSrc ? (
          <img
            className="card-poster"
            src={posterSrc}
            alt={movie.Title}
            loading="lazy"
            onError={(e) => {
              e.target.style.display = 'none';
              e.target.nextSibling.style.display = 'flex';
            }}
          />
        ) : null}
        <div
          className="card-poster-placeholder"
          style={{ display: posterSrc ? 'none' : 'flex' }}
        >
          🎬
          <span>{movie.Title}</span>
        </div>

        <div className="card-overlay-badges">
          {inWatched && <div className="overlay-badge watched">✓ Watched</div>}
          {inWatchlist && !inWatched && <div className="overlay-badge listed">⋯ Listed</div>}
        </div>
      </div>

      <div className="card-body">
        <div className="card-title">{movie.Title}</div>
        <div className="card-meta">
          <span className="card-year">{movie.Year}</span>
          <span className={`type-badge ${typeClass}`}>
            {movie.Type === 'series' ? 'Series' : 'Movie'}
          </span>
          {movie.imdbRating && (
            <span className="imdb-badge">{movie.imdbRating}</span>
          )}
        </div>

        {showActions && (
          <div className="card-actions">
            <button className="btn btn-outline btn-sm" onClick={() => onOpenDetail?.(movie.imdbID)}>
              Details
            </button>
            {inWatched ? (
              <button className="btn btn-ghost btn-sm" style={{ color: 'var(--green)' }}>
                ✓ Watched
              </button>
            ) : inWatchlist ? (
              <button
                className="btn btn-ghost btn-sm"
                style={{ color: 'var(--red)' }}
                onClick={() => removeWatchlist.mutate()}
                disabled={removeWatchlist.isPending}
              >
                {removeWatchlist.isPending ? '…' : '× Remove'}
              </button>
            ) : (
              <button
                className="btn btn-gold btn-sm"
                onClick={() => addWatchlist.mutate()}
                disabled={addWatchlist.isPending}
              >
                {addWatchlist.isPending ? '…' : '+ Watchlist'}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
