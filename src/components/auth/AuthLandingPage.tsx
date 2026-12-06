import React, { useState } from 'react';
import {
  Shield,
  GraduationCap,
  BookOpen,
  Atom,
  Brain,
  CheckCircle2,
  AlertCircle,
  Lock,
  Eye,
  EyeOff,
  Globe,
  Award,
  Mail,
  User,
  KeyRound,
  ArrowLeft,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { FounderFooter } from '../common/FounderFooter';
import { NexoraLogoIcon } from '../common/NexoraLogoIcon';

type AuthCardMode = 'login' | 'register' | 'forgot';

export const AuthLandingPage: React.FC = () => {
  const {
    signInWithGoogle,
    registerWithEmailPassword,
    signInWithEmailPassword,
    sendPasswordReset,
    authLoading,
    authError,
    setAuthError,
    authSuccessNotice,
    setAuthSuccessNotice,
    setGuestPreview,
    activeClass,
    setActiveClass,
    activeCurriculum,
    setActiveCurriculum,
  } = useApp();

  const [mode, setMode] = useState<AuthCardMode>('login');
  const [selectedGrade, setSelectedGrade] = useState<string>(activeClass || '8');
  const [selectedCurriculum, setSelectedBoard] = useState<'ICSE'>('ICSE');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const switchMode = (nextMode: AuthCardMode) => {
    setMode(nextMode);
    setAuthError(null);
    setAuthSuccessNotice(null);
  };

  const handleGoogleSignIn = async () => {
    setActiveClass(selectedGrade);
    setActiveCurriculum(selectedCurriculum);
    await signInWithGoogle(selectedGrade, selectedCurriculum);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await signInWithEmailPassword({ email, password });
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setActiveClass(selectedGrade);
    setActiveCurriculum(selectedCurriculum);
    await registerWithEmailPassword({
      name: fullName,
      email,
      password,
      confirmPassword,
      grade: selectedGrade,
    });
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendPasswordReset(email);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0B132B] via-[#1E1B4B] to-[#0f172a] text-slate-100 flex flex-col justify-between selection:bg-purple-500 selection:text-white">
      {/* Top Header */}
      <header className="px-6 py-5 flex items-center justify-between border-b border-indigo-900/40 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <NexoraLogoIcon className="w-10 h-10 rounded-2xl shadow-lg shadow-indigo-500/30 shrink-0" />
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-extrabold text-2xl tracking-tight bg-gradient-to-r from-white via-indigo-100 to-purple-200 bg-clip-text text-transparent">
                NEXORA
              </span>
              <span className="px-2 py-0.5 text-xs font-black uppercase tracking-wider bg-indigo-600 text-white rounded-md shadow-sm">
                AI
              </span>
            </div>
            <p className="text-[11px] text-indigo-200/70 font-medium">
              Class 8–10 ICSE • JEE Foundation, Main &amp; Advanced
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setGuestPreview(true)}
            className="text-xs font-semibold px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-indigo-100 transition-colors border border-white/10 flex items-center gap-1.5 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5 text-indigo-300" />
            <span>Explore Preview Mode</span>
          </button>
        </div>
      </header>

      {/* Main Content Hero */}
      <main className="max-w-7xl mx-auto px-6 py-10 flex-1 flex flex-col lg:flex-row items-center justify-center gap-12 lg:gap-16 w-full">
        {/* Left Column: Pedagogical Value Proposition */}
        <div className="flex-1 space-y-6 text-center lg:text-left">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-500/10 border border-indigo-400/30 text-indigo-300 text-xs font-semibold backdrop-blur-md">
            <Award className="w-3.5 h-3.5 text-amber-400" />
            <span>Next-Gen Intelligent Learning &amp; Testing Ecosystem</span>
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-[1.15] text-white">
            Learn Smarter. Think Deeper.{' '}
            <span className="bg-gradient-to-r from-purple-400 via-pink-400 to-indigo-300 bg-clip-text text-transparent">
              Achieve More.
            </span>
          </h1>

          <p className="text-slate-300 text-sm sm:text-base leading-relaxed max-w-xl mx-auto lg:mx-0">
            All-in-one educational platform engineered for ICSE Class 8–10, JEE Foundation, and JEE aspirants. Real-time AI doubt solving, authentic NTA CBT mock testing, interactive virtual labs, and complete chapter-wise notes.
          </p>

          {/* Key Feature Badges */}
          <div className="grid grid-cols-2 sm:grid-cols-2 gap-3 pt-2 max-w-lg mx-auto lg:mx-0 text-left">
            <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-xs flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-purple-500/20 text-purple-300 flex items-center justify-center shrink-0">
                <Brain className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-white">NEXORA AI Tutor</h4>
                <p className="text-[11px] text-slate-400">Step-by-step LaTeX math &amp; science solver</p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-xs flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-indigo-500/20 text-indigo-300 flex items-center justify-center shrink-0">
                <BookOpen className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-white">NTA CBT Test Series</h4>
                <p className="text-[11px] text-slate-400">Timed full-length JEE Main &amp; Advanced mocks</p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-xs flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-pink-500/20 text-pink-300 flex items-center justify-center shrink-0">
                <Atom className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-white">Virtual Science Labs</h4>
                <p className="text-[11px] text-slate-400">Interactive physics, chemistry &amp; math simulations</p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-xs flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                <Shield className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-white">Firebase Secured</h4>
                <p className="text-[11px] text-slate-400">Google &amp; Email Auth with Firestore sync</p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Authentication Portal Card */}
        <div className="w-full max-w-md bg-slate-900/90 rounded-3xl border border-indigo-500/30 p-6 sm:p-8 shadow-2xl backdrop-blur-xl space-y-5">
          <div className="text-center space-y-1">
            <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              {mode === 'login'
                ? 'Welcome Back'
                : mode === 'register'
                ? 'Create Student Account'
                : 'Reset Password'}
            </h2>
            <p className="text-xs text-slate-400">
              {mode === 'forgot'
                ? 'Enter your registered email to receive a password reset link'
                : 'Sign in or register to save your study progress in Cloud Firestore'}
            </p>
          </div>

          {mode !== 'forgot' && (
            <div className="grid grid-cols-2 p-1 rounded-2xl bg-slate-800/80 border border-slate-700/60 text-xs font-bold">
              <button
                type="button"
                data-testid="auth-tab-login"
                onClick={() => switchMode('login')}
                className={`py-2 rounded-xl transition-all cursor-pointer ${
                  mode === 'login'
                    ? 'bg-indigo-600 text-white shadow-md'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                data-testid="auth-tab-register"
                onClick={() => switchMode('register')}
                className={`py-2 rounded-xl transition-all cursor-pointer ${
                  mode === 'register'
                    ? 'bg-indigo-600 text-white shadow-md'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Register
              </button>
            </div>
          )}

          {/* Error Banner */}
          {authError && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl bg-rose-500/20 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-bold text-rose-300">Authentication Notice</p>
                <p className="text-[11px] mt-0.5 text-rose-200 leading-relaxed">{authError}</p>
              </div>
              <button
                type="button"
                onClick={() => setAuthError(null)}
                className="text-rose-400 hover:text-rose-200 text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
          )}

          {/* Success Banner */}
          {authSuccessNotice && (
            <div
              role="status"
              className="p-3.5 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-xs text-emerald-200 flex items-start gap-2.5"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <p className="flex-1 text-[11px] leading-relaxed">{authSuccessNotice}</p>
              <button
                type="button"
                onClick={() => setAuthSuccessNotice(null)}
                className="text-emerald-400 hover:text-emerald-200 text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
          )}

          {/* Login Form */}
          {mode === 'login' && (
            <form onSubmit={handleLoginSubmit} className="space-y-3.5 text-xs">
              <div>
                <label htmlFor="landing-login-email" className="block text-slate-300 font-semibold mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="landing-login-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@example.com"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-800/90 border border-indigo-500/30 text-white font-medium outline-none focus:border-indigo-400"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="landing-login-password" className="text-slate-300 font-semibold">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="text-[11px] text-indigo-300 hover:text-indigo-200 font-semibold cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="landing-login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full pl-9 pr-10 py-2.5 rounded-xl bg-slate-800/90 border border-indigo-500/30 text-white font-medium outline-none focus:border-indigo-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:opacity-95 text-white font-extrabold text-sm shadow-lg shadow-indigo-600/30 transition-all disabled:opacity-60 cursor-pointer"
              >
                {authLoading ? 'Signing In...' : 'Sign In with Email'}
              </button>
            </form>
          )}

          {/* Register Form */}
          {mode === 'register' && (
            <form onSubmit={handleRegisterSubmit} className="space-y-3 text-xs">
              <div>
                <label htmlFor="landing-reg-name" className="block text-slate-300 font-semibold mb-1">
                  Student Full Name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="landing-reg-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-800/90 border border-indigo-500/30 text-white font-medium outline-none focus:border-indigo-400"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="landing-reg-email" className="block text-slate-300 font-semibold mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="landing-reg-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@example.com"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-800/90 border border-indigo-500/30 text-white font-medium outline-none focus:border-indigo-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="landing-reg-password" className="block text-slate-300 font-semibold mb-1">
                    Password
                  </label>
                  <input
                    id="landing-reg-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 6 chars"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-800/90 border border-indigo-500/30 text-white font-medium outline-none focus:border-indigo-400"
                  />
                </div>
                <div>
                  <label htmlFor="landing-reg-confirm" className="block text-slate-300 font-semibold mb-1">
                    Confirm
                  </label>
                  <input
                    id="landing-reg-confirm"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-800/90 border border-indigo-500/30 text-white font-medium outline-none focus:border-indigo-400"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:opacity-95 text-white font-extrabold text-sm shadow-lg shadow-indigo-600/30 transition-all disabled:opacity-60 cursor-pointer"
              >
                {authLoading ? 'Creating Account...' : 'Create Account & Continue'}
              </button>
            </form>
          )}

          {/* Forgot Password Form */}
          {mode === 'forgot' && (
            <form onSubmit={handleForgotSubmit} className="space-y-4 text-xs">
              <div>
                <label htmlFor="landing-forgot-email" className="block text-slate-300 font-semibold mb-1">
                  Registered Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="landing-forgot-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@example.com"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-800/90 border border-indigo-500/30 text-white font-medium outline-none focus:border-indigo-400"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-sm transition-all disabled:opacity-60 cursor-pointer"
              >
                {authLoading ? 'Sending Reset Link...' : 'Send Password Reset Link'}
              </button>

              <button
                type="button"
                onClick={() => switchMode('login')}
                className="w-full py-2 flex items-center justify-center gap-1.5 text-xs text-indigo-300 hover:text-indigo-200 font-semibold cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Sign In</span>
              </button>
            </form>
          )}

          {mode !== 'forgot' && (
            <>
              <div className="relative flex items-center py-0.5">
                <div className="flex-1 border-t border-slate-700/80" />
                <span className="px-3 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  or continue with
                </span>
                <div className="flex-1 border-t border-slate-700/80" />
              </div>

              {/* Class & Curriculum Preference for quick Google setup */}
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1 flex items-center gap-1">
                    <GraduationCap className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Your Class</span>
                  </label>
                  <select
                    value={selectedGrade}
                    onChange={(e) => setSelectedGrade(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-slate-800/90 border border-indigo-500/30 text-white font-semibold outline-none focus:border-indigo-400 transition-colors"
                  >
                    <option value="8">Class 8 (ICSE)</option>
                    <option value="9">Class 9 (ICSE)</option>
                    <option value="10">Class 10 (ICSE)</option>
                    <option value="jee_foundation">JEE Foundation</option>
                    <option value="jee_prep">JEE Preparation</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1 flex items-center gap-1">
                    <Globe className="w-3.5 h-3.5 text-purple-400" />
                    <span>Curriculum</span>
                  </label>
                  <select
                    value={selectedCurriculum}
                    onChange={(e) => setSelectedBoard(e.target.value as 'ICSE')}
                    className="w-full p-2.5 rounded-xl bg-slate-800/90 border border-indigo-500/30 text-white font-semibold outline-none focus:border-indigo-400 transition-colors"
                  >
                    <option value="ICSE">ICSE Board</option>
                  </select>
                </div>
              </div>

              {/* Google Sign-In Button */}
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={authLoading}
                className="w-full flex items-center justify-center gap-3 py-3 px-5 rounded-2xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-sm shadow-xl hover:scale-[1.01] active:scale-[0.99] transition-all disabled:opacity-60 cursor-pointer"
              >
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                <span>Sign in with Google</span>
              </button>

              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={() => setGuestPreview(true)}
                  className="text-xs text-indigo-300 hover:text-indigo-200 underline underline-offset-4 font-semibold cursor-pointer"
                >
                  Continue as Guest Explorer →
                </button>
              </div>
            </>
          )}

          <div className="pt-3 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
            <span className="flex items-center gap-1.5 text-slate-400">
              <Lock className="w-3.5 h-3.5 text-emerald-400" />
              <span>Firebase Auth &amp; Firestore Protected</span>
            </span>
            <span className="text-slate-500">v2.5</span>
          </div>
        </div>
      </main>

      <FounderFooter variant="auth" />
    </div>
  );
};
