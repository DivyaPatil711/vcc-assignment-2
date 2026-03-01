import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function Register() {
  const [displayName, setDisplayName] = useState('');
  const [email,       setEmail]       = useState('');
  const [password,    setPassword]    = useState('');
  const [confirm,     setConfirm]     = useState('');
  const [loading,     setLoading]     = useState(false);
  const { register } = useAuth();
  const toast        = useToast();
  const navigate     = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    if (!email || !password || !displayName) { toast.error('Please fill in all fields'); return; }
    if (password !== confirm)   { toast.error('Passwords do not match'); return; }
    if (password.length < 8)    { toast.error('Password must be at least 8 characters'); return; }
    setLoading(true);
    try {
      await register(email, password, displayName);
      toast.success('Welcome to CineVault! 🎬');
      navigate('/search');
    } catch (err) {
      const msg = err.response?.status === 409
        ? 'Email already registered'
        : err.userMessage || 'Registration failed';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-logo">
          <div className="auth-logo-eyebrow">✦ Cinevault</div>
          <div className="auth-logo-title">Create Account</div>
          <p style={{ color: 'var(--text-muted)', fontSize: 14, marginTop: 8 }}>
            Start your cinematic journey
          </p>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Display Name</label>
            <input type="text" className="form-input" placeholder="Your name"
              value={displayName} onChange={e => setDisplayName(e.target.value)}
              autoFocus required />
          </div>
          <div className="form-group">
            <label className="form-label">Email</label>
            <input type="email" className="form-input" placeholder="your@email.com"
              value={email} onChange={e => setEmail(e.target.value)}
              autoComplete="email" required />
          </div>
          <div className="form-group">
            <label className="form-label">Password</label>
            <input type="password" className="form-input" placeholder="Min 8 characters"
              value={password} onChange={e => setPassword(e.target.value)}
              autoComplete="new-password" required />
          </div>
          <div className="form-group">
            <label className="form-label">Confirm Password</label>
            <input type="password" className="form-input" placeholder="Repeat password"
              value={confirm} onChange={e => setConfirm(e.target.value)} required />
          </div>
          <button type="submit" className="btn btn-gold btn-full btn-lg"
            disabled={loading} style={{ marginTop: 4 }}>
            {loading
              ? <><div className="loading-spinner" style={{ borderTopColor: '#07070e' }}></div> Creating…</>
              : 'Create Account'}
          </button>
        </form>

        <div className="auth-footer">
          Already have an account?{' '}
          <Link to="/login" style={{ color: 'var(--gold)', fontWeight: 600 }}>Sign in</Link>
        </div>
      </div>
    </div>
  );
}
