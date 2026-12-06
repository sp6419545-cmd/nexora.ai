import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
  Image as ImageIcon,
  Video,
} from 'lucide-react';
import { fetchGeminiAiStatus } from '../../services/geminiAiService';
import {
  subscribeGlobalIntegrationSettings,
} from '../../services/googleIntegrationService';
import {
  GeminiAiStatusResponse,
  GlobalIntegrationSetting,
  GoogleServiceId,
} from '../../types';

export const SettingsGoogleHubSection: React.FC = () => {
  const [globalSettings, setGlobalSettings] = useState<
    Partial<Record<GoogleServiceId, GlobalIntegrationSetting>>
  >({});
  const [statusData, setStatusData] = useState<GeminiAiStatusResponse | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);

  const loadStatus = async () => {
    setCheckingHealth(true);
    try {
      const s = await fetchGeminiAiStatus();
      setStatusData(s);
    } catch {
      // Keep prior status cleanly
    } finally {
      setCheckingHealth(false);
    }
  };

  useEffect(() => {
    const unsubGlobal = subscribeGlobalIntegrationSettings(setGlobalSettings);
    void loadStatus();
    return () => {
      unsubGlobal();
    };
  }, []);

  const serviceRows = [
    {
      id: 'gemini_tutor' as GoogleServiceId,
      key: 'tutor' as const,
      title: 'Gemini AI Tutor',
      subtitle: 'Class 8–12 ICSE / CBSE / JEE step-by-step tutor & multimodal notes',
      icon: Sparkles,
      accent: 'from-indigo-600 to-cyan-600',
    },
    {
      id: 'gemini_image' as GoogleServiceId,
      key: 'image' as const,
      title: 'Gemini AI Image Pro',
      subtitle: 'Text-to-Image generation & reference editing + local Canvas OCR',
      icon: ImageIcon,
      accent: 'from-purple-600 to-pink-600',
    },
    {
      id: 'gemini_video' as GoogleServiceId,
      key: 'video' as const,
      title: 'Gemini AI Video Studio',
      subtitle: 'Gemini Omni 1.2 Flash text/image-to-video Interactions API',
      icon: Video,
      accent: 'from-blue-600 to-indigo-600',
    },
  ];

  return (
    <section
      data-testid="settings-openai-hub"
      className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>Google Gemini AI Services &amp; Backend Status</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Official server-side Gemini API integration (GEMINI_API_KEY stored securely on backend; never exposed to browser).
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadStatus()}
          disabled={checkingHealth}
          className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-60 min-h-[36px]"
        >
          {checkingHealth ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5" />
          )}
          <span>Check Status</span>
        </button>
      </div>

      {statusData && !statusData.keyConfigured && (
        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
          <span>
            Server <code>GEMINI_API_KEY</code> is currently unset. Local offline Book Intelligence, STEM solvers, Canvas OCR, and saved studios continue working without interruption.
          </span>
        </div>
      )}

      <div className="space-y-2.5">
        {serviceRows.map((row) => {
          const Icon = row.icon;
          const svc = statusData?.services?.[row.key];
          const fsDisabled = globalSettings[row.id]?.enabled === false;
          const isReady = !fsDisabled && svc?.status === 'ready';
          const isPaused = fsDisabled || svc?.status === 'disabled';

          return (
            <div
              key={row.id}
              data-testid={`settings-gemini-card-${row.key}`}
              className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3">
                <div
                  className={`w-10 h-10 rounded-xl bg-gradient-to-tr ${row.accent} text-white flex items-center justify-center shrink-0`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                      {row.title}
                    </p>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {svc?.model || 'Gemini'}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                        isPaused
                          ? 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          : isReady
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                      }`}
                    >
                      {statusData === null ? (
                        'Checking...'
                      ) : isPaused ? (
                        'Paused by Admin'
                      ) : isReady ? (
                        <>
                          <CheckCircle2 className="w-3 h-3" />
                          Ready
                        </>
                      ) : (
                        <>
                          <AlertCircle className="w-3 h-3" />
                          {svc?.status === 'error' ? 'Quota / Error' : 'Key Unset'}
                        </>
                      )}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {row.subtitle}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
