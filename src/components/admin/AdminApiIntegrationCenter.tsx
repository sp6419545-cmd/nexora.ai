import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Cpu,
  Database,
  Lock,
  RefreshCw,
  Server,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { resolvedFirebaseConfig } from '../../firebase';
import {
  OPENAI_SERVICES_CATALOG,
  type AdminOpenAiStatusPayload,
  type GlobalIntegrationSetting,
  type GoogleServiceId,
  type MultiAiProviderTestEntry,
  fetchAdminOpenAiStatus,
  runAdminOpenAiLiveTest,
  saveGlobalIntegrationSetting,
  subscribeGlobalIntegrationSettings,
} from '../../services/googleIntegrationService';

import { formatAdminAuthError } from '../../utils/systemStatusUtils';

interface AdminApiIntegrationCenterProps {
  refreshTrigger?: number;
  onStatusUpdated?: () => void;
}

export const AdminApiIntegrationCenter: React.FC<AdminApiIntegrationCenterProps> = ({
  refreshTrigger = 0,
  onStatusUpdated,
}) => {
  const { user, setActiveView } = useApp();
  const adminUid = user.uid || user.id || 'admin';

  const [openAiStatus, setOpenAiStatus] = useState<AdminOpenAiStatusPayload | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [testingLive, setTestingLive] = useState(false);
  const [liveTestResult, setLiveTestResult] = useState<{
    ok: boolean;
    setupPending?: boolean;
    message: string;
    latencyMs?: number;
    providers?: MultiAiProviderTestEntry[];
  } | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [globalSettings, setGlobalSettings] = useState<
    Partial<Record<GoogleServiceId, GlobalIntegrationSetting>>
  >({});
  const [savingServiceId, setSavingServiceId] = useState<GoogleServiceId | null>(null);

  const refreshStatus = async () => {
    setLoadingStatus(true);
    setStatusError(null);
    try {
      const snap = await fetchAdminOpenAiStatus();
      setOpenAiStatus(snap);
    } catch (err: any) {
      setStatusError(formatAdminAuthError(err?.message));
    } finally {
      setLoadingStatus(false);
    }
  };

  useEffect(() => {
    void refreshStatus();
  }, [refreshTrigger]);

  useEffect(() => {
    const unsub = subscribeGlobalIntegrationSettings(setGlobalSettings);
    return () => unsub();
  }, []);

  const handleRunLiveTest = async () => {
    setTestingLive(true);
    setLiveTestResult(null);
    setStatusError(null);
    try {
      const res = await runAdminOpenAiLiveTest();
      if (res.statusSnapshot) {
        setOpenAiStatus(res.statusSnapshot);
      }
      const isMissingKey = res.diagnostic?.code === 'MISSING_API_KEY';
      setLiveTestResult({
        ok: res.ok,
        setupPending: isMissingKey,
        latencyMs: res.latencyMs,
        providers: res.providers,
        message: res.ok
          ? `Live Multi-AI reply received via ${res.providerUsed?.toUpperCase() || 'AI'} (${res.model}) in ${res.latencyMs}ms: "${res.replyPreview || 'NEXORA_OK'}"`
          : isMissingKey
          ? 'Setup Pending: Add free GEMINI_API_KEY or HF_TOKEN (or optional OPENAI_API_KEY) in AI Studio Secrets.'
          : `${res.diagnostic?.code || 'ERROR'}: ${res.diagnostic?.message || 'Multi-AI live connection test failed.'}`,
      });
      onStatusUpdated?.();
    } catch (err: any) {
      setLiveTestResult({
        ok: false,
        message: formatAdminAuthError(err?.message),
      });
    } finally {
      setTestingLive(false);
    }
  };

  const handleToggleGlobalService = async (serviceId: GoogleServiceId, currentEnabled: boolean) => {
    setSavingServiceId(serviceId);
    setStatusError(null);
    try {
      await saveGlobalIntegrationSetting(serviceId, !currentEnabled, adminUid);
    } catch (err: any) {
      setStatusError(formatAdminAuthError(err?.message));
    } finally {
      setSavingServiceId(null);
    }
  };

  const connectionStatusLabel =
    loadingStatus && !openAiStatus
      ? 'Checking...'
      : !openAiStatus
      ? 'Unavailable'
      : openAiStatus.status === 'connected'
      ? 'Connected'
      : openAiStatus.status === 'not_configured'
      ? 'Setup Pending'
      : 'Error';

  const connectionStatusColor =
    openAiStatus?.status === 'connected'
      ? 'text-emerald-600 dark:text-emerald-400'
      : openAiStatus?.status === 'not_configured'
      ? 'text-amber-600 dark:text-amber-400'
      : openAiStatus?.status === 'error' || statusError
      ? 'text-rose-600 dark:text-rose-400'
      : 'text-slate-900 dark:text-white';

  return (
    <div data-testid="admin-api-integration-center" className="space-y-6">
      {/* Multi-AI Connection Center */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Cpu className="w-5 h-5 text-indigo-600" />
              <span>Multi-AI API Connection Center</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Server-side secret verification across free-tier Gemini 4 Hydrogen (GEMINI_API_KEY), Hugging Face Inference (HF_TOKEN), and optional OpenAI fallback. Keys never leave the backend.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void refreshStatus()}
              disabled={loadingStatus}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingStatus ? 'animate-spin' : ''}`} />
              <span>{loadingStatus ? 'Refreshing...' : 'Refresh'}</span>
            </button>
            <button
              type="button"
              data-testid="admin-test-openai-btn"
              onClick={() => void handleRunLiveTest()}
              disabled={testingLive}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm disabled:opacity-50 cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>{testingLive ? 'Testing Multi-AI...' : 'Test Multi-AI Connection'}</span>
            </button>
          </div>
        </div>

        {statusError && (
          <div
            data-testid="admin-openai-status-error"
            className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{statusError}</span>
          </div>
        )}

        {liveTestResult && (
          <div
            data-testid="admin-openai-test-result"
            className={`p-3.5 rounded-xl border text-xs space-y-2 ${
              liveTestResult.ok
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                : liveTestResult.setupPending
                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
            }`}
          >
            <div className="font-semibold flex items-center gap-2.5">
              {liveTestResult.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{liveTestResult.message}</span>
            </div>
            {liveTestResult.providers && liveTestResult.providers.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2 pt-1">
                {liveTestResult.providers.map((p) => (
                  <div
                    key={p.providerId}
                    className="p-2.5 rounded-lg bg-white/75 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-700 text-[11px] space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2 font-extrabold">
                      <span>{p.label}</span>
                      <span>{p.ok ? `OK (${p.latencyMs}ms)` : p.configured ? 'Error' : 'Missing Key'}</span>
                    </div>
                    <p className="text-[10px] opacity-80 truncate">
                      {p.diagnostic?.message || `${p.model} (${p.tier} tier)`}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <Lock className="w-3 h-3" />
              AI Engine Status
            </p>
            <p className={`text-sm font-black mt-1 ${connectionStatusColor}`}>
              {connectionStatusLabel}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 truncate">
              {openAiStatus?.activeProviderLabel || openAiStatus?.provider || 'Multi-AI Engine'}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <Activity className="w-3 h-3" />
              Active Free Model
            </p>
            <p className="text-sm font-black mt-1 text-indigo-600 dark:text-indigo-400 truncate">
              {openAiStatus?.activeModel || 'gemini-4-hydrogen'}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 truncate">
              Fast: {openAiStatus?.fastModel || 'gemini-3.1-flash-lite'}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <Server className="w-3 h-3" />
              Response Latency &amp; Cache
            </p>
            <p className="text-sm font-black mt-1 text-emerald-600 dark:text-emerald-400 tabular-nums">
              {openAiStatus?.lastLatencyMs ? `${openAiStatus.lastLatencyMs}ms last test` : openAiStatus?.usage?.avgLatencyMs ? `${openAiStatus.usage.avgLatencyMs}ms avg` : 'Run test to measure'}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              Requests: {openAiStatus?.usage?.totalRequests ?? 0} • Cache Hits: {openAiStatus?.usage?.cacheHits ?? 0}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <Database className="w-3 h-3" />
              Firebase &amp; Token Usage
            </p>
            <p className="text-sm font-black mt-1 text-slate-900 dark:text-white truncate">
              {openAiStatus?.firebaseProjectId || resolvedFirebaseConfig.projectId}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              Tokens: {(openAiStatus?.usage?.totalTokens ?? 0).toLocaleString()}
              {openAiStatus?.lastSuccessAt
                ? ` • OK ${new Date(openAiStatus.lastSuccessAt).toLocaleTimeString()}`
                : ''}
            </p>
          </div>
        </div>

        {/* Provider Secret Readiness Matrix */}
        {openAiStatus?.providers && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-900 dark:text-white">Google Gemini (Primary)</span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${openAiStatus.geminiConfigured ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300' : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'}`}>
                  {openAiStatus.geminiConfigured ? 'Free Connected' : 'Free • Add Key'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                GEMINI_API_KEY ({openAiStatus.providers.gemini?.primaryModel || 'gemini-4-hydrogen'})
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-900 dark:text-white">Hugging Face (Fallback)</span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${openAiStatus.huggingFaceConfigured ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300' : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'}`}>
                  {openAiStatus.huggingFaceConfigured ? 'Free Connected' : 'Free • Add Token'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                HF_TOKEN ({openAiStatus.providers.huggingface?.primaryModel || 'Qwen2.5-72B'})
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-900 dark:text-white">OpenAI (Optional)</span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${openAiStatus.openaiConfigured ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'}`}>
                  {openAiStatus.openaiConfigured ? 'Connected' : 'Optional Paid'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                OPENAI_API_KEY ({openAiStatus.providers.openai?.primaryModel || 'gpt-4.1-mini'})
              </p>
            </div>
          </div>
        )}

        {openAiStatus?.status === 'not_configured' && (
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs space-y-1">
            <p className="font-extrabold text-amber-800 dark:text-amber-200">
              Setup Pending: Add Free-Tier Server Secrets (No Billing Required)
            </p>
            <p className="text-amber-700 dark:text-amber-300">
              Add free <code className="px-1 py-0.5 rounded bg-amber-100 dark:bg-amber-900/60 font-mono">GEMINI_API_KEY</code> (Google AI Studio) and/or <code className="px-1 py-0.5 rounded bg-amber-100 dark:bg-amber-900/60 font-mono">HF_TOKEN</code> (Hugging Face) in AI Studio server environment Secrets to enable cloud chat, TTS WAV audio, and Image Studio. Built-in deterministic Math &amp; Chemistry solvers are already active.
            </p>
          </div>
        )}

        {openAiStatus?.errorsByCategory && Object.keys(openAiStatus.errorsByCategory).length > 0 && (
          <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
            {Object.entries(openAiStatus.errorsByCategory).map(([cat, count]) => (
              <span
                key={cat}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 tabular-nums"
              >
                {cat}: {count}
              </span>
            ))}
          </div>
        )}

        {openAiStatus?.lastError && openAiStatus?.status === 'error' && (
          <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs space-y-1">
            <p className="font-extrabold text-rose-800 dark:text-rose-200">
              Latest Diagnostic Notice: {openAiStatus.lastError.code}
            </p>
            <p className="text-rose-700 dark:text-rose-300">{openAiStatus.lastError.message}</p>
          </div>
        )}
      </section>

      {/* Platform Multi-AI Availability Control */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
              <span>Platform Multi-AI Availability Control</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Enable or disable cloud Multi-AI features across NEXORA (AI Tutor, Study Workspace, Bio Lab, Visual Diagrams, and Studio).
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveView('settings')}
            className="px-3.5 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-xs font-bold hover:bg-indigo-100 cursor-pointer"
          >
            Open AI Engine Hub in Settings →
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {OPENAI_SERVICES_CATALOG.map((svc) => {
            const setting = globalSettings[svc.id];
            const isEnabled = setting ? setting.enabled : true;
            const isSaving = savingServiceId === svc.id;
            return (
              <div
                key={svc.id}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                    {svc.name}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {svc.category}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => void handleToggleGlobalService(svc.id, isEnabled)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold transition-colors cursor-pointer shrink-0 ${
                    isEnabled
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-300'
                  }`}
                >
                  {isSaving ? 'Saving...' : isEnabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
