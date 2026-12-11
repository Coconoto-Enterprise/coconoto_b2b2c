import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, Loader2, Lock, ShieldCheck } from 'lucide-react';
import Logo from '../assets/Logo_1.png';

const VintageLogin: React.FC = () => {
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      const response = await fetch('/api/auth', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ action: 'admin-login', password }),
      });

      const data = await response.json();

      if (data.success && data.mailUser) {
        // Store login status and navigate to dashboard
        localStorage.setItem('adminLoggedIn', 'true');
        localStorage.setItem('currentMailUser', JSON.stringify(data.mailUser));
        navigate('/vintage-dashboard');
      } else {
        setError('Invalid password. Please try again.');
      }
    } catch (err) {
      setError('Login failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#faf8f4] flex flex-col">
      {/* Warm brand wash — same green/brown family as the site, not a new palette */}
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -top-40 -right-32 h-[28rem] w-[28rem] rounded-full bg-[#8CC63F]/20 blur-3xl" />
        <div className="absolute top-1/2 -left-40 h-[26rem] w-[26rem] rounded-full bg-[#6F4A32]/10 blur-3xl" />
      </div>

      <header className="w-full">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <button
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-2 text-sm text-[#6F4A32]/80 transition-colors hover:text-[#6F4A32]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Back to Coconoto</span>
            <span className="sm:hidden">Back</span>
          </button>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#6F4A32]/15 bg-white/70 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6F4A32]">
            <ShieldCheck className="h-3 w-3" />
            Restricted
          </span>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:py-14">
        <div className="w-full max-w-sm">
          {/* Wordmark sits at its own aspect ratio; the old 80×80 emoji tile
              letterboxed the 6.28:1 logo down to a few pixels tall. */}
          <div className="mb-8 flex flex-col items-center text-center">
            <img src={Logo} alt="Coconoto" className="h-9 w-auto object-contain" />
            <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#6F4A32]/60">
              Heritage Portal
            </p>
          </div>

          <div className="rounded-2xl border border-[#6F4A32]/10 bg-white p-7 shadow-[0_18px_45px_-25px_rgba(31,22,17,0.35)] sm:p-8">
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#1f1611]">
              Vintage access
            </h1>
            <p className="mt-1.5 text-sm text-[#6F4A32]/70">
              Enter the shared password to open the admin dashboard.
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
                >
                  {error}
                </div>
              )}

              <div>
                <label htmlFor="password" className="mb-2 block text-sm font-semibold text-[#3f2d22]">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6F4A32]/40" />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    autoComplete="current-password"
                    className="w-full rounded-xl border border-[#6F4A32]/20 bg-white py-3 pl-10 pr-12 text-sm text-[#1f1611] placeholder:text-[#6F4A32]/35 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/25"
                    placeholder="Enter password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-[#6F4A32]/45 transition hover:bg-[#faf8f4] hover:text-[#6F4A32]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-700/40 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Signing in...
                  </>
                ) : (
                  'Enter Vintage Portal'
                )}
              </button>
            </form>

            <div className="mt-7 border-t border-[#6F4A32]/10 pt-5 text-center">
              <p className="text-xs text-[#6F4A32]/60">Established heritage, sustainable future.</p>
              <button
                onClick={() => navigate('/')}
                className="mt-1.5 text-xs font-medium text-[#6F4A32] underline-offset-4 transition hover:underline"
              >
                Return to main site
              </button>
            </div>
          </div>

          <p className="mt-6 text-center text-[11px] text-[#6F4A32]/45">
            Coconoto Limited &middot; Internal use only
          </p>
        </div>
      </main>
    </div>
  );
};

export default VintageLogin;
