import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { aiService, watchedService } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function TasteProfile() {
  const { profile, refreshProfile } = useAuth();
  const toast = useToast();
  const [aiStatus, setAiStatus] = useState(null);

  const { data: watchedData } = useQuery({
    queryKey: ['watched'],
    queryFn: () => watchedService.getAll().then(r => r.data),
  });

  const { data: statsData } = useQuery({
    queryKey: ['stats'],
    queryFn: () => watchedService.getStats().then(r => r.data),
  });

  const analyze = useMutation({
    mutationFn: () => aiService.analyzeTaste(),
    onSuccess: async () => {
      await refreshProfile();
      toast.ai('Taste profile generated! 🧠');
    },
    onError: (err) => {
      toast.error(err.userMessage || 'AI analysis failed');
    },
  });

  const checkAI = useMutation({
    mutationFn: () => aiService.getStatus(),
    onSuccess: ({ data }) => setAiStatus(data),
    onError: () => setAiStatus({ connected: false }),
  });

  const watchedCount = watchedData?.count || 0;
  const tasteProfile = profile?.tasteProfile;

  return (
    <>
      <div className="ai-panel">
        <div className="ai-header">
          <div className="ai-pulse"></div>
          <div className="ai-label">Ollama AI · Taste Analysis</div>
        </div>
        <div className="ai-title">Your Cinema DNA</div>
        <p style={{ color: 'var(--text-dim)', fontSize: 15, marginBottom: 20, lineHeight: 1.6 }}>
          Based on your {watchedCount} watched titles and reviews, the AI will analyze your cinematic preferences and build a deep taste profile.
          {watchedCount < 2 && ' Watch and review at least 2 titles to get started.'}
        </p>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            className="btn btn-gold btn-lg"
            onClick={() => analyze.mutate()}
            disabled={analyze.isPending || watchedCount < 2}
          >
            {analyze.isPending ? (
              <><div className="loading-spinner loading-spinner-purple" style={{ width: 16, height: 16 }}></div> Analyzing…</>
            ) : tasteProfile ? '🧠 Re-Analyze' : '🧠 Analyze My Taste'}
          </button>
          <button
            className="btn btn-outline btn-sm"
            onClick={() => checkAI.mutate()}
            disabled={checkAI.isPending}
          >
            Test Ollama
          </button>
        </div>

        {aiStatus && (
          <div style={{ marginTop: 16, fontSize: 13, fontFamily: 'var(--font-mono)', color: aiStatus.connected ? 'var(--green)' : 'var(--red)' }}>
            {aiStatus.connected
              ? `✓ Ollama connected · Model: ${aiStatus.currentModel} · Available: ${aiStatus.availableModels?.join(', ') || 'none'}`
              : `✗ Ollama offline — ${aiStatus.message}`}
          </div>
        )}
      </div>

      {tasteProfile ? (
        <>
          <div className="ai-panel">
            <div className="ai-header">
              <div className="ai-pulse"></div>
              <div className="ai-label">Your Profile · Based on {tasteProfile.basedOnCount} titles</div>
            </div>
            <div className="ai-output">{tasteProfile.text}</div>
            {tasteProfile.tags?.length > 0 && (
              <div className="taste-tags">
                {tasteProfile.tags.map(t => (
                  <div key={t} className="taste-tag">{t}</div>
                ))}
              </div>
            )}
          </div>

          {statsData && (
            <div style={{ background: 'var(--bg2)', border: '1px solid var(--border-soft)', borderRadius: 'var(--radius)', padding: 24 }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: 2, textTransform: 'uppercase', color: 'var(--gold)', marginBottom: 16 }}>
                Your Genre Breakdown
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {statsData.topGenres?.map(({ genre, count }) => (
                  <div key={genre} style={{ background: 'var(--bg3)', border: '1px solid var(--border-soft)', borderRadius: 8, padding: '8px 16px', display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 14, color: 'var(--text)' }}>{genre}</span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--gold)', background: 'var(--gold-dim)', borderRadius: 20, padding: '1px 7px' }}>{count}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      ) : watchedCount >= 2 ? (
        <div className="empty-state">
          <div className="empty-icon">🎭</div>
          <div className="empty-title">No taste profile yet</div>
          <div className="empty-desc">Click "Analyze My Taste" above to generate your profile.</div>
        </div>
      ) : (
        <div className="empty-state">
          <div className="empty-icon">📽️</div>
          <div className="empty-title">Not enough data yet</div>
          <div className="empty-desc">
            Watch and review at least 2 titles ({2 - watchedCount} more to go) to unlock your taste analysis.
          </div>
        </div>
      )}
    </>
  );
}
