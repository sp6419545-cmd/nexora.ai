import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import {
  fetchPublicOpenAiHealthStatus,
  subscribeGlobalIntegrationSettings,
  type PublicOpenAiHealthResult,
} from '../../services/googleIntegrationService';
import { GlobalIntegrationSetting, GoogleServiceId } from '../../types';

export const SettingsGoogleHubSection: React.FC = () => {
  const [globalSettings, setGlobalSettings] = useState<
    Partial<Record<GoogleServiceId, GlobalIntegrationSetting>>
  >({});
  const [health, setHealth] = useState<PublicOpenAiHealthResult | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);

  useEffect(() => {
    const unsubGlobal = subscribeGlobalIntegrationSettings(setGlobalSettings);
    let cancelled = false;
    void fetchPublicOpenAiHealthStatus().then((h) => {
      if (!cancelled) setHealth(h);
    });
    return () => {
      cancelled = true;
      unsubGlobal();
    };
  }, []);

  const aiDisabledByAdmin = globalSettings.openai?.enabled === false;
  const anyAiReady = Boolean(health?.multiAiConfigured);

  const handleRefreshHealth = async () => {
    setCheckingHealth(true);
    try {
      const h = await fetchPublicOpenAiHealthStatus({ force: true });
      setHealth(h);
    } finally {
      setCheckingHealth(false);
    }
  };

  const providerCards = [
    {
      id: 'gemini',
      name: 'Google Gemini (Free Tier)',
      detail: 'gemini-4-hydrogen • gemini-3.1-flash-lite • TTS WAV',
      ready: Boolean(health?.geminiConfigured),
      tier: 'Free Tier',
    },
    {
      id: 'huggingface',
      name: 'Hugging Face Router (Free Tier)',
      detail: 'Qwen2.5-72B Chat + FLUX.1-schnell Image Studio',
      ready: Boolean(health?.huggingFaceConfigured),
      tier: 'Free Tier',
    },
    {
      id: 'openai',
      name: 'OpenAI Responses API',
      detail: 'Optional tertiary failover (gpt-4.1-mini / gpt-image-1)',
      ready: Boolean(health?.openaiConfigured),
      tier: 'Optional Paid',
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
            <span>Multi-AI Engine Hub</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Free-tier-first AI architecture powering NEXORA Tutor, Bio Lab, Workspace, Image Studio, and Audio Speech.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleRefreshHealth()}
          disabled={checkingHealth}
          className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-60 min-h-[36px]"
        >
          {checkingHealth ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5" />
          )}
          <span>Check Health</span>
        </button>
      </div>

      <div
        data-testid="openai-hub-card"
        className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-600 to-indigo-600 text-white flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                NEXORA Multi-AI Orchestrator
              </p>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                  aiDisabledByAdmin
                    ? 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    : anyAiReady
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                }`}
              >
                {aiDisabledByAdmin ? (
                  'Disabled'
                ) : anyAiReady ? (
                  <>
                    <CheckCircle2 className="w-3 h-3" />
                    Connected
                  </>
                ) : health === null ? (
                  'Checking...'
                ) : (
                  <>
                    <AlertCircle className="w-3 h-3" />
                    Keys Pending (Local STEM Ready)
                  </>
                )}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {health?.activeModel && anyAiReady
                ? `Active: ${health.activeProviderLabel} (${health.activeModel}) • Local Math & Chemistry solvers always active`
                : 'Local Math & Chemistry solvers active • Add free GEMINI_API_KEY or HF_TOKEN in Secrets for cloud AI'}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        {providerCards.map((p) => (
          <div
            key={p.id}
            className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/50 border border-slate-200/80 dark:border-slate-800 space-y-1"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold text-slate-900 dark:text-slate-100 truncate">
                {p.name}
              </span>
              <span
                className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase shrink-0 ${
                  p.ready
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : p.tier === 'Free Tier'
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                    : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {p.ready ? 'Ready' : p.tier}
              </span>
            </div>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">{p.detail}</p>
          </div>
        ))}
      </div>
    </section>
  );
};
