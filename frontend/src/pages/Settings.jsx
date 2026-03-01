import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { authService, aiService } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function Settings() {
  const { user, profile, refreshProfile, logout } = useAuth();
  const toast = useToast();

  const [displayName, setDisplayName] = useState(profile?.displayName || user?.displayName || '');
  const [ollamaModel, setOllamaModel] = useState(profile?.ollamaModel || 'llama3.2');
  const [currentPw,   setCurrentPw]   = useState('');
  const [newPw,       setNewPw]       = useState('');
  const [confirmPw,   setConfirmPw]   = useState('');
  const [aiStatus,    setAiStatus]    = useState(null);
  const [testLoading, setTestLoading] = useState(false);

  // Available Ollama Cloud models
  const MODELS = [
    { id: 'llama3.2',         label: 'Llama 3.2 (fast)'         },
    { id: 'llama3.3',         label: 'Llama 3.3 (balanced)'      },
    { id: 'gpt-oss:120b',     label: 'GPT OSS 120B (powerful)'  },
    { id: 'mistral',          label: 'Mistral'                   },
    { id: 'gemma2',           label: 'Gemma 2'                   },
    { id: 'qwen2.5',          label: 'Qwen 2.5'                  },
    { id: 'deepseek-r1',      label: 'DeepSeek R1'               },
    { id: 'phi3',             label: 'Phi-3 (lightweight)'       },
  ];

  const saveProfile = useMutation({
    mutationFn: () => authService.updateProfile({ displayName, ollamaModel }),
    onSuccess: async () => { await refreshProfile(); toast.success('Settings saved ✓'); },
    onError:   ()  => toast.error('Failed to save settings'),
  });

  const changePassword = useMutation({
    mutationFn: () => authService.changePassword({ currentPassword: currentPw, newPassword: newPw }),
    onSuccess: () => {
      toast.success('Password changed. Please log in again.');
      setCurrentPw(''); setNewPw(''); setConfirmPw('');
      setTimeout(logout, 1500);
    },
    onError: err => toast.error(err.userMessage || 'Failed to change password'),
  });

  async function handlePasswordChange(e) {
    e.preventDefault();
    if (newPw !== confirmPw) { toast.error('New passwords do not match'); return; }
    if (newPw.length < 8)   { toast.error('Password must be at least 8 characters'); return; }
    changePassword.mutate();
  }

  async function testOllama() {
    setTestLoading(true);
    try {
      const { data } = await aiService.getStatus();
      setAiStatus(data);
      if (data.connected) {
        toast.success(`Connected to Ollama Cloud ✓ — ${data.availableModels?.length || 0} models available`);
      } else {
        toast.error(data.error || 'Cannot connect to Ollama Cloud');
      }
    } catch {
      setAiStatus({ connected: false, error: 'Request failed' });
      toast.error('Connection test failed');
    } finally {
      setTestLoading(false);
    }
  }

  return (
    <>
      <div className="section-header">
        <div className="section-title">Settings</div>
      </div>

      {/* ── Profile ──────────────────────────── */}
      <div className="settings-section">
        <div className="settings-section-title">Profile</div>
        <div className="form-group">
          <div className="form-label">Email</div>
          <input
            type="text" className="form-input" value={user?.email || ''} disabled
            style={{ opacity: 0.5 }}
          />
          <div className="form-hint">Email cannot be changed.</div>
        </div>
        <div className="form-group">
          <div className="form-label">Display Name</div>
          <input
            type="text" className="form-input" placeholder="Your name"
            value={displayName} onChange={e => setDisplayName(e.target.value)} maxLength={60}
          />
        </div>
      </div>

      {/* ── Ollama Cloud ─────────────────────── */}
      <div className="settings-section">
        <div className="settings-section-title">🤖 Ollama Cloud — AI Model</div>

        <div style={{
          display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px',
          background: 'var(--bg3)', borderRadius: 'var(--radius-sm)', marginBottom: 18,
          border: '1px solid var(--border-soft)',
        }}>
          <span style={{ fontSize: 18 }}>☁️</span>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>Connected to Ollama Cloud</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              API key configured in server <code style={{ color: 'var(--gold)' }}>.env</code> file
            </div>
          </div>
        </div>

        <div className="form-group">
          <div className="form-label">Select Model</div>
          <select
            className="search-type-select"
            style={{ width: '100%', padding: '10px 14px', fontSize: 14 }}
            value={ollamaModel}
            onChange={e => setOllamaModel(e.target.value)}
          >
            {MODELS.map(m => (
              <option key={m.id} value={m.id}>{m.label}</option>
            ))}
          </select>
          <div className="form-hint">
            Or type a custom model name below:
          </div>
          <input
            type="text" className="form-input" placeholder="e.g. llama3.2, mistral, gpt-oss:120b"
            value={ollamaModel} onChange={e => setOllamaModel(e.target.value)}
            style={{ marginTop: 8 }}
          />
        </div>

        <button
          className="btn btn-outline btn-sm"
          onClick={testOllama}
          disabled={testLoading}
        >
          {testLoading
            ? <><div className="loading-spinner" style={{ width: 13, height: 13 }}></div> Testing…</>
            : '🔌 Test Ollama Cloud Connection'}
        </button>

        {aiStatus && (
          <div style={{
            marginTop: 12, padding: '10px 14px', background: 'var(--bg3)',
            borderRadius: 'var(--radius-sm)', fontFamily: 'var(--font-mono)', fontSize: 12,
          }}>
            {aiStatus.connected ? (
              <div>
                <span style={{ color: 'var(--green)' }}>✓ Connected to Ollama Cloud</span>
                <br />
                <span style={{ color: 'var(--text-muted)' }}>
                  Current model: {aiStatus.currentModel}
                  {aiStatus.availableModels?.length > 0 && (
                    <> · Available: {aiStatus.availableModels.join(', ')}</>
                  )}
                </span>
              </div>
            ) : (
              <div>
                <span style={{ color: 'var(--red)' }}>✗ {aiStatus.error}</span>
                {aiStatus.message && (
                  <div style={{ color: 'var(--text-muted)', marginTop: 4 }}>{aiStatus.message}</div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Save ─────────────────────────────── */}
      <div style={{ marginBottom: 28 }}>
        <button
          className="btn btn-gold btn-lg"
          onClick={() => saveProfile.mutate()}
          disabled={saveProfile.isPending}
        >
          {saveProfile.isPending
            ? <><div className="loading-spinner" style={{ borderTopColor: '#07070e', width: 16, height: 16 }}></div> Saving…</>
            : 'Save Settings'}
        </button>
      </div>

      {/* ── Change Password ───────────────────── */}
      <div className="settings-section">
        <div className="settings-section-title">🔑 Change Password</div>
        <form onSubmit={handlePasswordChange}>
          <div className="form-group">
            <div className="form-label">Current Password</div>
            <input type="password" className="form-input" value={currentPw}
              onChange={e => setCurrentPw(e.target.value)} placeholder="Current password" required />
          </div>
          <div className="form-group">
            <div className="form-label">New Password</div>
            <input type="password" className="form-input" value={newPw}
              onChange={e => setNewPw(e.target.value)} placeholder="Min 8 characters" required />
          </div>
          <div className="form-group">
            <div className="form-label">Confirm New Password</div>
            <input type="password" className="form-input" value={confirmPw}
              onChange={e => setConfirmPw(e.target.value)} placeholder="Repeat new password" required />
          </div>
          <button type="submit" className="btn btn-outline" disabled={changePassword.isPending}>
            {changePassword.isPending ? 'Updating…' : 'Change Password'}
          </button>
        </form>
      </div>

      {/* ── Danger Zone ──────────────────────── */}
      <div className="settings-section" style={{ borderColor: 'rgba(224,60,60,0.2)' }}>
        <div className="settings-section-title" style={{ color: 'var(--red)' }}>Danger Zone</div>
        <p style={{ color: 'var(--text-muted)', fontSize: 14, marginBottom: 16 }}>
          Sign out removes your session from this device.
        </p>
        <button className="btn btn-danger" onClick={logout}>Sign Out</button>
      </div>
    </>
  );
}
