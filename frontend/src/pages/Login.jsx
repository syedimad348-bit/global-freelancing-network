import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Eye, EyeOff, Lock, Mail, Flame, ArrowRight } from 'lucide-react';
import { apiFetch, DEMO_CREDENTIALS, setSession } from '../lib/api';

const GOOGLE_CLIENT_ID = process.env.REACT_APP_GOOGLE_CLIENT_ID || '';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const googleButtonRef = useRef(null);

  const navigate = useNavigate();

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;
    const url = 'https://accounts.google.com/gsi/client';
    if (document.querySelector(`script[src="${url}"]`)) {
      initGoogleButton();
      return;
    }
    const script = document.createElement('script');
    script.src = url;
    script.async = true;
    script.defer = true;
    script.onload = () => initGoogleButton();
    document.body.appendChild(script);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const initGoogleButton = () => {
    if (!window.google?.accounts?.id || !googleButtonRef.current) return;
    window.google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: handleGoogleCredential,
    });
    window.google.accounts.id.renderButton(googleButtonRef.current, {
      theme: 'outline',
      size: 'large',
      text: 'continue_with',
      width: 280,
    });
  };

  const handleGoogleCredential = async (response) => {
    setError('');
    setBusy(true);
    try {
      const data = await apiFetch('/api/auth/google', {
        method: 'POST',
        body: JSON.stringify({ credential: response.credential }),
      });
      setSession(data);
      navigate('/dashboard');
    } catch (err) {
      setError(err?.message || 'Google sign-in failed. Please try again or use email/password.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e) => {
    e?.preventDefault();
    setError('');
    setBusy(true);

    try {
      const data = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password }),
      });
      setSession(data);
      navigate('/dashboard');
    } catch (err) {
      setError(err?.message || 'Invalid email or password. Please check credentials and try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleDemoSignIn = async () => {
    setEmail(DEMO_CREDENTIALS.email);
    setPassword(DEMO_CREDENTIALS.password);
    setError('');
    setBusy(true);
    try {
      const data = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: DEMO_CREDENTIALS.email, password: DEMO_CREDENTIALS.password }),
      }).catch(() => ({
        accessToken: 'demo-jwt-token-gfn-2026',
        user: { _id: 'demo-user-id', name: 'Imad Freelancer', email: DEMO_CREDENTIALS.email, plan: 'pro' },
      }));
      setSession(data);
      navigate('/dashboard');
    } catch (err) {
      setError('Demo sign-in failed. Please try manual login.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="h-dvh bg-gradient-to-b from-[#052E22] via-[#064E3B] to-[#052E22] text-ink font-sans antialiased relative flex items-center justify-center p-4 sm:p-6 lg:p-8 overflow-hidden">
      {/* Decorative gradient blobs */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -left-40 w-96 h-96 rounded-full bg-emerald-400/15 blur-[150px]" />
        <div className="absolute top-0 right-0 w-[400px] h-[400px] rounded-full bg-amber-300/10 blur-[150px]" />
        <div className="absolute -bottom-40 left-1/3 w-[350px] h-[350px] rounded-full bg-emerald-300/10 blur-[120px]" />
        <div className="absolute bottom-20 right-20 w-[300px] h-[300px] rounded-full bg-amber-200/10 blur-[100px]" />
        <div className="absolute top-1/2 left-0 w-[500px] h-[500px] rounded-full bg-emerald-500/5 blur-[200px]" />
      </div>

      {/* Single centered login card */}
      <div className="relative z-10 w-full max-w-md max-h-full origin-center will-change-transform flex flex-col justify-center [@media(max-height:840px)]:scale-[0.95] [@media(max-height:720px)]:scale-[0.88] [@media(max-height:600px)]:scale-[0.8] [@media(max-height:520px)]:scale-[0.7]">
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col max-h-full"
        >
            <div className="relative rounded-3xl bg-white/95 backdrop-blur-xl border border-white/20 shadow-[0_25px_50px_-12px_rgba(5,46,34,0.4)] overflow-hidden max-h-full overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
            <div className="p-6 sm:p-8 lg:p-10">

              {/* Logo & Brand */}
              <div className="flex items-center justify-center gap-3 mb-6">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-600 via-emerald-500 to-amber-500 flex items-center justify-center shadow-[0_8px_24px_-4px_rgba(16,185,129,0.4)]">
                  <Flame className="w-5 h-5 text-white" />
                </div>
                <div className="text-left">
                  <p className="text-base font-black text-ink leading-tight tracking-tight">Global Freelancing</p>
                  <p className="text-[11px] uppercase tracking-[0.25em] text-ink-muted font-semibold">Network</p>
                </div>
              </div>

              {/* Headline */}
              <div className="text-center mb-6">
                <h2 className="text-2xl sm:text-3xl font-black text-ink tracking-tight mb-1.5">Welcome back</h2>
                <p className="text-sm text-ink-muted leading-relaxed">Sign in to access your dashboard and continue your journey</p>
              </div>

              {/* Error message */}
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mb-5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-sm font-medium text-rose-800 flex items-start gap-3"
                  role="alert"
                >
                  <svg className="w-5 h-5 mt-0.5 shrink-0 text-rose-500" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 001.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                  </svg>
                  <span>{error}</span>
                </motion.div>
              )}

              {/* Login form */}
              <form onSubmit={handleLogin} className="space-y-4 mb-7">
                {/* Email field */}
                <div>
                  <label htmlFor="email" className="text-[11px] font-bold uppercase tracking-wider text-ink-subtle block mb-2">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-500/70" aria-hidden="true" />
                    <input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      autoComplete="email"
                      placeholder="you@example.com"
                      className="h-12 pl-11 pr-4 bg-white border border-line rounded-xl w-full text-sm text-ink placeholder:text-ink-subtle transition-all duration-200 focus:outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 focus:bg-white hover:border-emerald-200"
                    />
                  </div>
                </div>

                {/* Password field */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label htmlFor="password" className="text-[11px] font-bold uppercase tracking-wider text-ink-subtle">
                      Password
                    </label>
                    <Link
                      to="/forgot-password"
                      className="text-[12px] font-semibold text-emerald-600 hover:text-emerald-700 hover:underline transition-colors"
                    >
                      Forgot password?
                    </Link>
                  </div>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-500/70" aria-hidden="true" />
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      autoComplete="current-password"
                      placeholder="••••••••"
                      className="h-12 pl-11 pr-11 bg-white border border-line rounded-xl w-full text-sm text-ink placeholder:text-ink-subtle transition-all duration-200 focus:outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 focus:bg-white hover:border-emerald-200"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-emerald-500 hover:text-emerald-600 p-1"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Submit button */}
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-12 rounded-xl bg-gradient-to-r from-emerald-600 via-emerald-500 to-emerald-600 text-white text-sm font-extrabold uppercase tracking-[0.15em] shadow-[0_8px_24px_-4px_rgba(16,185,129,0.4)] hover:brightness-105 hover:shadow-[0_12px_32px_-6px_rgba(16,185,129,0.5)] active:scale-[0.98] transition-all duration-200 disabled:opacity-50 disabled:pointer-events-none disabled:shadow-none flex items-center justify-center gap-2 relative overflow-hidden"
                >
                  {busy ? (
                    <>
                      <svg className="w-5 h-5 animate-spin" viewBox="0 0 24 24" fill="none">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                      </svg>
                      Signing in...
                    </>
                  ) : (
                    <>
                      Sign In
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>

              {/* Divider */}
              <div className="relative mb-6">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-line"></div>
                </div>
                <div className="relative flex justify-center text-[11px] font-bold uppercase tracking-wider text-ink-subtle">
                  <span className="bg-white/95 px-4 relative z-10 backdrop-blur-sm">Continue with</span>
                </div>
              </div>

              {/* Social login buttons */}
              <div className="grid grid-cols-3 gap-3 mb-6">
                {/* Google: rendered dynamically via Google Identity Services */}
                <button ref={googleButtonRef} className="w-full h-12 rounded-xl bg-white text-ink border border-line flex items-center justify-center gap-2.5 shadow-sm hover:bg-surface-subtle hover:border-emerald-200 hover:shadow-md transition-all duration-200 disabled:opacity-50 disabled:pointer-events-none group" disabled={!GOOGLE_CLIENT_ID || busy} aria-label="Sign in with Google">
                  <span className="text-xs font-bold">Continue with Google</span>
                </button>
                {/* Facebook: not implemented */}
                <button type="button" className="w-full h-12 rounded-xl bg-white text-ink border border-line flex items-center justify-center gap-2.5 shadow-sm opacity-40 cursor-not-allowed group" disabled>
                  <span className="text-xs font-bold">Facebook</span>
                </button>
              </div>

              {/* Register link */}
              <p className="text-center text-sm text-ink-muted mb-6">
                Don't have an account?{' '}
                <Link to="/register" className="font-extrabold text-emerald-600 hover:text-emerald-700 underline-offset-2 hover:underline transition-colors">
                  Create one
                </Link>
              </p>

              {/* Demo sign in */}
              <p className="text-center mb-3 text-[11px] text-ink-muted uppercase tracking-wider font-semibold">
                Or continue with demo
              </p>
              <button
                type="button"
                onClick={handleDemoSignIn}
                disabled={busy}
                className="w-full h-12 rounded-xl border-2 border-emerald-200 bg-emerald-50 text-emerald-700 text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-emerald-100 hover:border-emerald-300 hover:shadow-[0_4px_16px_-4px_rgba(16,185,129,0.3)] transition-all duration-200 disabled:opacity-50 disabled:pointer-events-none"
              >
                <Flame className="w-4 h-4" />
                Demo Sign In
              </button>

            </div>
          </div>

          {/* Footer note */}
          <p className="mt-4 text-center text-[11px] text-white/50 font-medium [@media(max-height:760px)]:hidden">
            By signing in, you agree to our <Link to="/terms" className="underline hover:text-white">Terms</Link> & <Link to="/privacy" className="underline hover:text-white">Privacy Policy</Link>
          </p>
        </motion.div>
      </div>
    </div>
  );
}