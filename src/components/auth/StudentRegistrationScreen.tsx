import React, { useState } from 'react';
import {
  GraduationCap,
  Mail,
  User,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  LogOut,
  ArrowRight,
  Award,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { validateRegistrationForm } from '../../utils/academicUtils';
import { FounderFooter } from '../common/FounderFooter';
import { NexoraLogoIcon } from '../common/NexoraLogoIcon';

const CLASS_OPTIONS: Array<{
  id: '8' | '9' | '10';
  title: string;
  subtitle: string;
  badge: string;
}> = [
  { id: '8', title: 'Class 8 – ICSE', subtitle: 'Middle School ICSE Foundation', badge: 'CISCE' },
  { id: '9', title: 'Class 9 – ICSE', subtitle: 'ICSE Secondary Part I Syllabus', badge: 'CISCE' },
  { id: '10', title: 'Class 10 – ICSE', subtitle: 'ICSE Board Exam Preparation', badge: 'Board' },
];

export const StudentRegistrationScreen: React.FC = () => {
  const { user, firebaseUser, completeStudentRegistration, logout } = useApp();

  const [fullName, setFullName] = useState(
    user.name && user.name !== 'Guest Scholar' ? user.name : firebaseUser?.displayName || ''
  );
  const [selectedGrade, setSelectedGrade] = useState<'8' | '9' | '10'>(
    user.grade === '8' || user.grade === '9' || user.grade === '10' ? user.grade : '10'
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const verifiedEmail = user.email || firebaseUser?.email || '';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateRegistrationForm({ name: fullName, grade: selectedGrade });
    if (!validation.valid) {
      setError(validation.error || 'Please check your registration details.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await completeStudentRegistration({
        name: validation.name,
        grade: validation.grade,
      });
    } catch (err: any) {
      setError(err?.message || 'Unable to complete registration. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0B132B] via-[#1E1B4B] to-[#0f172a] text-slate-100 flex flex-col justify-between">
      <header className="px-6 py-4 flex items-center justify-between border-b border-indigo-900/40 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <NexoraLogoIcon className="w-9 h-9 rounded-xl shadow-lg shadow-indigo-500/30 shrink-0" />
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-extrabold text-xl tracking-tight text-white">NEXORA</span>
              <span className="px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider bg-indigo-600 text-white rounded-md">
                AI
              </span>
            </div>
            <p className="text-[11px] text-indigo-200/70">ICSE Academic Portal Registration</p>
          </div>
        </div>

        <button
          type="button"
          onClick={logout}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-xl bg-slate-900/90 border border-indigo-500/30 rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-xl space-y-6">
          <div className="text-center space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-xs font-bold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Google Account Verified</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              Complete Your Student Profile
            </h1>
            <p className="text-xs sm:text-sm text-slate-400">
              Select your ICSE class to unlock your personalized syllabus, quizzes, and study materials.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl bg-rose-500/20 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <p className="flex-1">{error}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label
                htmlFor="reg-student-name"
                className="block text-xs font-bold text-slate-300 mb-1.5 flex items-center gap-1.5"
              >
                <User className="w-3.5 h-3.5 text-indigo-400" />
                <span>Student Full Name</span>
              </label>
              <input
                id="reg-student-name"
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Enter your full name"
                className="w-full px-4 py-3 rounded-xl bg-slate-800/90 border border-slate-700 focus:border-indigo-400 text-white text-sm font-semibold outline-none transition-colors"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="reg-student-email"
                  className="block text-xs font-bold text-slate-300 mb-1.5 flex items-center gap-1.5"
                >
                  <Mail className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Google Email (Verified)</span>
                </label>
                <input
                  id="reg-student-email"
                  type="email"
                  readOnly
                  value={verifiedEmail}
                  className="w-full px-4 py-3 rounded-xl bg-slate-800/50 border border-slate-800 text-slate-300 text-xs font-medium cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5 flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5 text-purple-400" />
                  <span>Board / Curriculum</span>
                </label>
                <div className="w-full px-4 py-3 rounded-xl bg-indigo-950/50 border border-indigo-500/30 text-indigo-200 text-xs font-bold flex items-center justify-between">
                  <span>ICSE (CISCE Board)</span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                </div>
              </div>
            </div>

            <div>
              <span className="block text-xs font-bold text-slate-300 mb-2 flex items-center gap-1.5">
                <GraduationCap className="w-3.5 h-3.5 text-indigo-400" />
                <span>Select Your Class Portal</span>
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {CLASS_OPTIONS.map((opt) => {
                  const active = selectedGrade === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectedGrade(opt.id)}
                      className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'bg-indigo-600/25 border-indigo-400 ring-2 ring-indigo-500/40 shadow-lg shadow-indigo-500/10'
                          : 'bg-slate-800/70 border-slate-700/80 hover:border-slate-500'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-black text-white">{opt.title}</span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-500/30 text-indigo-200">
                          {opt.badge}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1">{opt.subtitle}</p>
                    </button>
                  );
                })}
              </div>

              <div className="mt-2.5 p-3 rounded-xl bg-purple-950/40 border border-purple-500/30 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-xs font-extrabold text-purple-200 block">
                    NAXORA JEE Included Automatically
                  </span>
                  <span className="text-[11px] text-slate-300">
                    All Class 8, Class 9, and Class 10 students automatically unlock JEE Foundation, JEE Main &amp; JEE Advanced inside NAXORA JEE.
                  </span>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-purple-500/30 text-purple-200 shrink-0">
                  Included
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-indigo-600 via-purple-600 to-indigo-600 hover:opacity-95 text-white font-extrabold text-sm shadow-xl shadow-indigo-600/30 flex items-center justify-center gap-2 transition-all disabled:opacity-60 cursor-pointer"
            >
              <span>{submitting ? 'Setting up your ICSE portal...' : 'Enter My Learning Portal'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </main>

      <FounderFooter variant="auth" />
    </div>
  );
};
