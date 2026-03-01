import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function Login() {
  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [loading,  setLoading]  = useState(false);
  const { login } = useAuth();
  const toast     = useToast();
  const navigate  = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    if (!email || !password) { toast.error('Please fill in all fields'); return; }
    setLoading(true);
    try {
      await login(email, password);
      navigate('/search');
    } catch (err) {
      const msg = err.response?.status === 401
        ? 'Invalid email or password'
        : err.userMessage || 'Login failed';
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
          <div className="auth-logo-title">My Movie<span>Universe</span></div>
          <p style={{ color: 'var(--text-muted)', fontSize: 14, marginTop: 8 }}>
            Your personal cinematic world
          </p>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Email</label>
            <input type="email" className="form-input" placeholder="your@email.com"
              value={email} onChange={e => setEmail(e.target.value)}
              autoComplete="email" autoFocus required />
          </div>
          <div className="form-group">
            <label className="form-label">Password</label>
            <input type="password" className="form-input" placeholder="••••••••"
              value={password} onChange={e => setPassword(e.target.value)}
              autoComplete="current-password" required />
          </div>
          <button type="submit" className="btn btn-gold btn-full btn-lg"
            disabled={loading} style={{ marginTop: 8 }}>
            {loading
              ? <><div className="loading-spinner" style={{ borderTopColor: '#07070e' }}></div> Signing in…</>
              : 'Sign In'}
          </button>
        </form>

        <div className="auth-footer">
          Don't have an account?{' '}
          <Link to="/register" style={{ color: 'var(--gold)', fontWeight: 600 }}>Create one</Link>
        </div>
      </div>
    </div>
  );
}
