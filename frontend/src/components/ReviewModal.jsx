import { useState, useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { reviewsService } from '../services/api';
import { useToast } from '../context/ToastContext';

function StarInput({ value, onChange }) {
  const [hover, setHover] = useState(0);
  return (
    <div className="star-input">
      {[1, 2, 3, 4, 5].map(i => (
        <button
          key={i}
          type="button"
          className={`star-btn ${i <= (hover || value) ? 'filled' : ''}`}
          onMouseEnter={() => setHover(i)}
          onMouseLeave={() => setHover(0)}
          onClick={() => onChange(i === value ? 0 : i)}
          title={`${i} star${i > 1 ? 's' : ''}`}
        >
          ★
        </button>
      ))}
      {value > 0 && (
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-muted)', marginLeft: 8 }}>
          {value}/5
        </span>
      )}
    </div>
  );
}

export function ReviewModal({ imdbId, movieTitle, movieYear, movieType, onClose }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState('');
  const charLimit = 2000;

  // Load existing review
  const watchedItems = qc.getQueryData(['watched'])?.items || [];
  const existing = watchedItems.find(x => x.imdbID === imdbId);

  useEffect(() => {
    if (existing) {
      setRating(existing.rating || 0);
      setReview(existing.review || '');
    }
  }, [imdbId]);

  const saveReview = useMutation({
    mutationFn: () => reviewsService.update(imdbId, { rating, review }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['watched'] });
      toast.success('Review saved ✨');
      onClose();
    },
    onError: (err) => toast.error(err.userMessage || 'Failed to save review'),
  });

  const clearReview = useMutation({
    mutationFn: () => reviewsService.delete(imdbId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['watched'] });
      toast.info('Review cleared');
      onClose();
    },
  });

  if (!imdbId) return null;

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal modal-sm">
        <button className="modal-close" onClick={onClose}>✕</button>
        <div className="modal-body" style={{ padding: 32 }}>
          <div style={{ marginBottom: 24 }}>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700, marginBottom: 4 }}>
              {movieTitle}
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-muted)' }}>
              {movieYear} · {movieType === 'series' ? 'Series' : 'Movie'}
            </div>
          </div>

          <div className="form-group">
            <div className="form-label">Your Rating</div>
            <StarInput value={rating} onChange={setRating} />
          </div>

          <div className="form-group">
            <div className="form-label">Your Review</div>
            <textarea
              className="form-textarea"
              placeholder="What did you think? Share your honest take…"
              value={review}
              onChange={e => setReview(e.target.value.slice(0, charLimit))}
              rows={5}
            />
            <div className="form-hint" style={{ textAlign: 'right' }}>
              {review.length}/{charLimit}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              className="btn btn-gold"
              onClick={() => saveReview.mutate()}
              disabled={saveReview.isPending}
            >
              {saveReview.isPending ? (
                <><div className="loading-spinner" style={{ borderTopColor: '#07070e', width: 14, height: 14 }}></div> Saving…</>
              ) : 'Save Review'}
            </button>
            <button className="btn btn-outline" onClick={onClose}>Cancel</button>
            {(existing?.review || existing?.rating) && (
              <button
                className="btn btn-ghost"
                style={{ color: 'var(--red)', marginLeft: 'auto' }}
                onClick={() => clearReview.mutate()}
                disabled={clearReview.isPending}
              >
                Clear
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
