import React, { useState } from 'react';
import { useAuth } from '../../lib/authContext';
import { Shield, Mail, Lock, AlertCircle, Loader2 } from 'lucide-react';

export const Login: React.FC = () => {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError('Please enter both email and password.');
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      await login(email, password);
    } catch (err: any) {
      setError(err.message || 'Invalid credentials or connection error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0E14] flex flex-col justify-center items-center p-4 relative overflow-hidden font-sans">
      {/* Background visual accents */}
      <div className="absolute top-1/4 left-1/4 w-[300px] h-[300px] bg-red-900/10 rounded-full blur-[100px] pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-[300px] h-[300px] bg-amber-900/10 rounded-full blur-[100px] pointer-events-none" />

      {/* Login Card */}
      <div className="w-full max-w-md bg-[#121620]/80 border border-[#232B3C] rounded-lg shadow-2xl backdrop-blur-md p-8 relative z-10">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center p-3 bg-red-950/40 border border-red-500/30 rounded-lg text-red-500 mb-4 animate-pulse">
            <Shield className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-bold text-gray-100 tracking-tight">SentinelAI</h1>
          <p className="text-sm text-gray-400 mt-1">Industrial Safety Intelligence Platform</p>
        </div>

        {/* Error Banner */}
        {error && (
          <div className="mb-6 p-4 bg-red-950/40 border border-red-900/50 rounded-lg flex items-start gap-3 text-red-400 text-sm">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">
              Corporate Email
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-gray-500">
                <Mail className="w-4 h-4" />
              </span>
              <input
                type="email"
                required
                className="w-full pl-10 pr-4 py-2.5 bg-[#0B0E14] border border-[#232B3C] rounded-lg text-gray-200 placeholder-gray-600 focus:outline-none focus:border-red-500/50 focus:ring-1 focus:ring-red-500/30 transition-all text-sm"
                placeholder="safety.officer@sentinelai.demo"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={submitting}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">
              Access Password
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-gray-500">
                <Lock className="w-4 h-4" />
              </span>
              <input
                type="password"
                required
                className="w-full pl-10 pr-4 py-2.5 bg-[#0B0E14] border border-[#232B3C] rounded-lg text-gray-200 placeholder-gray-600 focus:outline-none focus:border-red-500/50 focus:ring-1 focus:ring-red-500/30 transition-all text-sm"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={submitting}
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 px-4 bg-red-650 hover:bg-red-650/95 active:bg-red-700 text-white font-medium rounded-lg text-sm transition-all focus:outline-none focus:ring-2 focus:ring-red-500/30 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              style={{ backgroundColor: '#B91C1C' }} // fallback solid high-contrast red
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verifying clearance...</span>
                </>
              ) : (
                <span>Initialize Command Session</span>
              )}
            </button>
          </div>

          <div className="text-center text-xs text-gray-500 flex items-center justify-center gap-2 py-1">
            <span className="h-px bg-[#232B3C] flex-1"></span>
            <span>OR</span>
            <span className="h-px bg-[#232B3C] flex-1"></span>
          </div>

          <div>
            <button
              type="button"
              disabled={submitting}
              onClick={async () => {
                setError(null);
                setSubmitting(true);
                try {
                  await login('safety.officer@sentinelai.demo', 'password123');
                } catch (err: any) {
                  setError(err.message || 'Bypass failed. Please check backend connection.');
                } finally {
                  setSubmitting(false);
                }
              }}
              className="w-full py-2.5 px-4 bg-[#1E293B] hover:bg-[#334155] text-gray-200 hover:text-white font-medium rounded-lg text-sm transition-all border border-[#334155] flex items-center justify-center gap-2"
            >
              <span>Quick Access (Bypass / Demo Mode)</span>
            </button>
          </div>
        </form>

        <div className="mt-8 text-center text-xs text-gray-500 border-t border-[#232B3C]/50 pt-6">
          <p>Restricted access for cleared facility supervisors and operators only.</p>
          <p className="mt-1">Default credentials: <span className="font-mono text-gray-400">safety.officer@sentinelai.demo / password123</span></p>
        </div>
      </div>
    </div>
  );
};
