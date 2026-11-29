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
  Globe,
  Award,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { FounderFooter } from '../common/FounderFooter';
import { NexoraLogoIcon } from '../common/NexoraLogoIcon';

export const AuthLandingPage: React.FC = () => {
  const {
    signInWithGoogle,
    authLoading,
    authError,
    setAuthError,
    setGuestPreview,
    activeClass,
    setActiveClass,
    activeCurriculum,
    setActiveCurriculum,
  } = useApp();

  const [selectedGrade, setSelectedGrade] = useState<string>(activeClass || '8');
  const [selectedCurriculum, setSelectedBoard] = useState<'ICSE'>('ICSE');

  const handleGoogleSignIn = async () => {
    setActiveClass(selectedGrade);
    setActiveCurriculum(selectedCurriculum);
    await signInWithGoogle(selectedGrade, selectedCurriculum);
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
              Class 8–10 ICSE • JEE Foundation, Main & Advanced
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setGuestPreview(true)}
            className="text-xs font-semibold px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-indigo-100 transition-colors border border-white/10 flex items-center gap-1.5"
          >
            <Eye className="w-3.5 h-3.5 text-indigo-300" />
            <span>Explore Preview Mode</span>
          </button>
        </div>
      </header>

      {/* Main Content Hero */}
      <main className="max-w-7xl mx-auto px-6 py-12 flex-1 flex flex-col lg:flex-row items-center justify-center gap-12 lg:gap-16 w-full">
        {/* Left Column: Pedagogical Value Proposition */}
        <div className="flex-1 space-y-6 text-center lg:text-left">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-500/10 border border-indigo-400/30 text-indigo-300 text-xs font-semibold backdrop-blur-md">
            <Award className="w-3.5 h-3.5 text-amber-400" />
            <span>Next-Gen Intelligent Learning & Testing Ecosystem</span>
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
                <p className="text-[11px] text-slate-400">Step-by-step LaTeX math & science solver</p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-xs flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-indigo-500/20 text-indigo-300 flex items-center justify-center shrink-0">
                <BookOpen className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-white">NTA CBT Test Series</h4>
                <p className="text-[11px] text-slate-400">Timed full-length JEE Main & Advanced mocks</p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-xs flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-pink-500/20 text-pink-300 flex items-center justify-center shrink-0">
                <Atom className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-white">Virtual Science Labs</h4>
                <p className="text-[11px] text-slate-400">Interactive physics, chemistry & math simulations</p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-xs flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                <Shield className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-white">Firebase Secured</h4>
                <p className="text-[11px] text-slate-400">Real Google Auth & persistent student records</p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Google Sign-In & Registration Portal Card */}
        <div className="w-full max-w-md bg-slate-900/90 rounded-3xl border border-indigo-500/30 p-6 sm:p-8 shadow-2xl backdrop-blur-xl space-y-6">
          <div className="text-center space-y-1">
            <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              Sign In & Registration
            </h2>
            <p className="text-xs text-slate-400">
              Sign in with your Google account to save your learning journey in Firestore
            </p>
          </div>

          {/* Error Banner */}
          {authError && (
            <div className="p-3.5 rounded-2xl bg-rose-500/20 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2.5 animate-shake">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-bold text-rose-300">Authentication Notice</p>
                <p className="text-[11px] mt-0.5 text-rose-200">{authError}</p>
              </div>
              <button
                onClick={() => setAuthError(null)}
                className="text-rose-400 hover:text-rose-200 text-xs font-bold"
              >
                ✕
              </button>
            </div>
          )}

          {/* Student Google Sign-In Flow */}
            <div className="space-y-5">
              {/* Grade & Curriculum Preference */}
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

              {/* Main Google Sign-In Button */}
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={authLoading}
                className="w-full flex items-center justify-center gap-3 py-3.5 px-5 rounded-2xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-sm shadow-xl hover:shadow-2xl hover:scale-[1.01] active:scale-[0.99] transition-all disabled:opacity-60 cursor-pointer"
              >
                {authLoading ? (
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
                    <span>Connecting to Google Account...</span>
                  </div>
                ) : (
                  <>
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
                  </>
                )}
              </button>

              {/* Automatic Registration Explanation */}
              <div className="p-3 rounded-2xl bg-indigo-950/40 border border-indigo-800/40 text-[11px] text-slate-300 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-indigo-300">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Instant Automatic Registration</span>
                </div>
                <p className="text-slate-400 leading-relaxed">
                  First-time Google Sign-In automatically creates your secure student profile in Cloud Firestore. Returning scholars are recognized seamlessly.
                </p>
              </div>

              {/* Guest Explore Option */}
              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={() => setGuestPreview(true)}
                  className="text-xs text-indigo-300 hover:text-indigo-200 underline underline-offset-4 font-semibold"
                >
                  Continue as Guest Explorer →
                </button>
              </div>
            </div>

          <div className="pt-3 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
            <span className="flex items-center gap-1.5 text-slate-400">
              <Lock className="w-3.5 h-3.5 text-emerald-400" />
              <span>Google Auth & Role-Verified Security</span>
            </span>
            <span className="text-slate-500">v2.5 Protected</span>
          </div>
        </div>
      </main>

      <FounderFooter variant="auth" />
    </div>
  );
};
