import React, { useEffect, useRef } from 'react';

const SHAPES = [
  { size: 80, x: 8, y: 15, delay: 0, color: 'rgba(124,58,237,0.15)' },
  { size: 120, x: 85, y: 10, delay: 1.2, color: 'rgba(139,92,246,0.1)' },
  { size: 60, x: 70, y: 70, delay: 0.6, color: 'rgba(219,39,119,0.12)' },
  { size: 100, x: 15, y: 75, delay: 1.8, color: 'rgba(124,58,237,0.08)' },
  { size: 50, x: 50, y: 45, delay: 2.4, color: 'rgba(8,145,178,0.1)' },
  { size: 70, x: 92, y: 55, delay: 0.9, color: 'rgba(124,58,237,0.12)' },
];

export default function Login() {
  const handleLogin = () => {
    const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001';
    window.location.href = `${backendUrl}/api/auth/mock-login?redirect=true`;
  };

  const handleMockLogin = async () => {
    const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001';
    const res = await fetch(`${backendUrl}/api/auth/mock-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'testuser@example.com' }),
      credentials: 'include',
    });
    if (res.ok) window.location.href = '/board/dashboard';
  };

  return (
    <div className="login-bg">
      {/* Animated floating shapes */}
      {SHAPES.map((s, i) => (
        <div key={i} className="login-shape" style={{
          width: s.size, height: s.size,
          left: `${s.x}%`, top: `${s.y}%`,
          background: s.color,
          animationDelay: `${s.delay}s`,
          borderRadius: i % 2 === 0 ? '30%' : '50%',
        }} />
      ))}

      {/* Card */}
      <div className="login-card fade-in">
        <div className="login-logo">
          <div className="login-logo-icon">W</div>
          <span className="login-logo-text">WhiteBoard</span>
        </div>

        <div className="login-title">
          Collaborate in real&#8209;time
        </div>
        <p className="login-sub">
          Draw, design, and ideate together — no matter where you are. Powered by live WebSocket sync.
        </p>

        <div className="login-features">
          {['✦ Real-time multi-user drawing', '✦ Shape, pen & text tools', '✦ Auto-save & export PNG'].map(f => (
            <span key={f} className="login-feature-tag">{f}</span>
          ))}
        </div>

        <button className="login-btn" onClick={handleMockLogin}>
          <svg width="18" height="18" viewBox="0 0 48 48" style={{ flexShrink: 0 }}>
            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
            <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.18 1.48-4.97 2.31-8.16 2.31-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
          </svg>
          Continue with Google
        </button>

        <div className="login-divider"><span>or</span></div>

        <button className="login-btn-secondary" onClick={handleMockLogin}>
          🧪 Demo Login (Test User)
        </button>

        <p className="login-hint">
          No account needed for demo · All data stored locally
        </p>
      </div>
    </div>
  );
}
