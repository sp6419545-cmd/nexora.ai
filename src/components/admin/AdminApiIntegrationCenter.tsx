import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Cpu,
  Database,
  Image as ImageIcon,
  Lock,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  Trash2,
  Video,
  Zap,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { resolvedFirebaseConfig } from '../../firebase';
import {
  clearAdminGeminiDiagnostics,
  runAdminGeminiConnectivityTest,
  saveAdminGeminiAiConfig,
} from '../../services/geminiAiService';
import {
  GOOGLE_SERVICES_CATALOG,
  type AdminOpenAiStatusPayload,
  type GlobalIntegrationSetting,
  type GoogleServiceId,
  fetchAdminOpenAiStatus,
  saveGlobalIntegrationSetting,
  subscribeGlobalIntegrationSettings,
} from '../../services/googleIntegrationService';
import type { GeminiServiceKey } from '../../types';
import { IMAGE_MODELS, TUTOR_MODELS } from '../../utils/geminiAiHelpers';
import { formatCostStatusLabel } from '../../utils/aiCostMonitor';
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

  const [statusPayload, setStatusPayload] = useState<AdminOpenAiStatusPayload | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [testingService, setTestingService] = useState<GeminiServiceKey | 'all' | null>(null);
  const [testResults, setTestResults] = useState<Array<{
    ok: boolean;
    service: string;
    model: string;
    latencyMs: number;
    message: string;
    errorCode?: string;
    billingRequired?: boolean;
  }> | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);

  const [globalSettings, setGlobalSettings] = useState<
    Partial<Record<GoogleServiceId, GlobalIntegrationSetting>>
  >({});
  const [savingServiceId, setSavingServiceId] = useState<GoogleServiceId | null>(null);

  const refreshStatus = async () => {
    setLoadingStatus(true);
    setStatusError(null);
    try {
      const snap = await fetchAdminOpenAiStatus();
      setStatusPayload(snap);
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

  const handleRunConnectivityTest = async (service: GeminiServiceKey | 'all') => {
    setTestingService(service);
    setTestResults(null);
    setStatusError(null);
    try {
      const res = await runAdminGeminiConnectivityTest(service);
      setTestResults(res.results);
      await refreshStatus();
      onStatusUpdated?.();
    } catch (err: any) {
      setStatusError(formatAdminAuthError(err?.message));
    } finally {
      setTestingService(null);
    }
  };

  const handleUpdateConfig = async (
    patch: Partial<{
      aiTutorEnabled: boolean;
      imageProEnabled: boolean;
      videoStudioEnabled: boolean;
      tutorModel: string;
      imageModel: string;
    }>
  ) => {
    setSavingConfig(true);
    setStatusError(null);
    try {
      await saveAdminGeminiAiConfig(patch);
      await refreshStatus();
      onStatusUpdated?.();
    } catch (err: any) {
      setStatusError(formatAdminAuthError(err?.message));
    } finally {
      setSavingConfig(false);
    }
  };

  const handleToggleGlobalService = async (serviceId: GoogleServiceId, currentEnabled: boolean) => {
    setSavingServiceId(serviceId);
    setStatusError(null);
    try {
      await saveGlobalIntegrationSetting(serviceId, !currentEnabled, adminUid);
      if (serviceId === 'gemini_tutor') {
        await saveAdminGeminiAiConfig({ aiTutorEnabled: !currentEnabled });
      } else if (serviceId === 'gemini_image') {
        await saveAdminGeminiAiConfig({ imageProEnabled: !currentEnabled });
      } else if (serviceId === 'gemini_video') {
        await saveAdminGeminiAiConfig({ videoStudioEnabled: !currentEnabled });
      }
      await refreshStatus();
    } catch (err: any) {
      setStatusError(formatAdminAuthError(err?.message));
    } finally {
      setSavingServiceId(null);
    }
  };

  const handleClearDiagnostics = async () => {
    try {
      await clearAdminGeminiDiagnostics();
      await refreshStatus();
    } catch (err: any) {
      setStatusError(formatAdminAuthError(err?.message));
    }
  };

  const gemini = statusPayload?.gemini;
  const keyConfigured = Boolean(gemini?.keyConfigured ?? statusPayload?.geminiConfigured);

  return (
    <div data-testid="admin-api-integration-center" className="space-y-6">
      {/* Google Gemini API Control & Telemetry Center */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Cpu className="w-5 h-5 text-indigo-600" />
              <span>Google Gemini API Integration &amp; Admin Control Center</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Monitor server-side <code>GEMINI_API_KEY</code> health, test AI Tutor / Image Pro / Video Studio connectivity, configure models, and inspect quota or error logs.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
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
              onClick={() => void handleRunConnectivityTest('all')}
              disabled={testingService !== null}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>{testingService === 'all' ? 'Testing All...' : 'Test All Gemini Services'}</span>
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

        {testResults && (
          <div data-testid="admin-openai-test-result" className="space-y-2">
            {testResults.map((res) => (
              <div
                key={res.service}
                className={`p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                  res.ok
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                    : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold">
                  {res.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                  )}
                  <span className="uppercase font-extrabold">[{res.service}]</span>
                  <span>{res.message}</span>
                </div>
                <span className="text-[11px] font-mono opacity-80">
                  {res.model} • {res.latencyMs}ms
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <Lock className="w-3 h-3" />
              Server GEMINI_API_KEY
            </p>
            <p
              className={`text-sm font-black mt-1 ${
                keyConfigured
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              {loadingStatus && !statusPayload
                ? 'Checking...'
                : keyConfigured
                ? 'Configured (Server Env)'
                : 'Not Configured'}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 truncate">
              Never exposed to client bundle
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <Activity className="w-3 h-3" />
              API Usage, Tokens &amp; Cost
            </p>
            <p className="text-sm font-black mt-1 text-indigo-600 dark:text-indigo-400 tabular-nums">
              {gemini?.usage?.totalRequests ?? 0} Calls • {(gemini?.usage?.totalTokens ?? 0).toLocaleString()} tok
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums truncate">
              {gemini?.usage?.successCount ?? 0} ok · {gemini?.usage?.errorCount ?? 0} err ·{' '}
              {formatCostStatusLabel(
                gemini?.usage?.estimatedCostUsd ?? 0,
                gemini?.usage?.paidTierRequests ?? 0,
                gemini?.usage?.freeTierRequests ?? 0
              )}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <Video className="w-3 h-3" />
              Video Job Queue
            </p>
            <p className="text-sm font-black mt-1 text-slate-900 dark:text-white tabular-nums">
              {gemini?.videoQueue?.activeCount ?? 0} Active
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              Max {gemini?.videoQueue?.maxConcurrentPerUser ?? 2} concurrent / user
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <Database className="w-3 h-3" />
              Firebase Project
            </p>
            <p className="text-sm font-black mt-1 text-slate-900 dark:text-white truncate">
              {statusPayload?.firebaseProjectId || resolvedFirebaseConfig.projectId}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {statusPayload?.firebaseConfigured ? 'Auth & Firestore Ready' : 'Config Missing'}
            </p>
          </div>
        </div>

        {/* Model Configuration + Individual Service Tests */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-indigo-500" />
                AI Tutor Model
              </span>
              <button
                type="button"
                onClick={() => void handleRunConnectivityTest('tutor')}
                disabled={testingService !== null}
                className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
              >
                {testingService === 'tutor' ? 'Testing...' : 'Test'}
              </button>
            </div>
            <select
              aria-label="Tutor Gemini model"
              disabled={savingConfig}
              value={gemini?.config?.tutorModel || 'gemini-4-hydrogen'}
              onChange={(e) => void handleUpdateConfig({ tutorModel: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold outline-none"
            >
              {TUTOR_MODELS.map((m) => (
                <option key={m} value={m}>
                  {m} {m === 'gemini-4-hydrogen' ? '(Free-Tier Default)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-purple-500" />
                AI Image Pro Model
              </span>
              <button
                type="button"
                onClick={() => void handleRunConnectivityTest('image')}
                disabled={testingService !== null}
                className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
              >
                {testingService === 'image' ? 'Testing...' : 'Test'}
              </button>
            </div>
            <select
              aria-label="Image Gemini model"
              disabled={savingConfig}
              value={gemini?.config?.imageModel || 'gemini-3.1-flash-lite-image'}
              onChange={(e) => void handleUpdateConfig({ imageModel: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold outline-none"
            >
              {IMAGE_MODELS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Video className="w-4 h-4 text-blue-500" />
                AI Video Studio Model
              </span>
              <button
                type="button"
                onClick={() => void handleRunConnectivityTest('video')}
                disabled={testingService !== null}
                className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
              >
                {testingService === 'video' ? 'Testing...' : 'Test'}
              </button>
            </div>
            <div className="px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-slate-700 dark:text-slate-200">
              {gemini?.config?.videoModel || 'gemini-omni-1.2-flash'}
            </div>
          </div>
        </div>
      </section>

      {/* Platform Gemini Service Availability Toggles */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
              <span>AI Feature Availability Toggles</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Enable or pause individual Google Gemini AI services platform-wide.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveView('settings')}
            className="px-3.5 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-xs font-bold hover:bg-indigo-100 cursor-pointer"
          >
            Open AI Hub in Settings →
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {GOOGLE_SERVICES_CATALOG.map((svc) => {
            const setting = globalSettings[svc.id];
            const runtimeEnabled =
              svc.id === 'gemini_tutor'
                ? gemini?.config?.aiTutorEnabled ?? true
                : svc.id === 'gemini_image'
                ? gemini?.config?.imageProEnabled ?? true
                : gemini?.config?.videoStudioEnabled ?? true;
            const isEnabled = setting ? setting.enabled && runtimeEnabled : runtimeEnabled;
            const isSaving = savingServiceId === svc.id;
            return (
              <div
                key={svc.id}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                    {svc.shortName}
                  </p>
                  <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                    {svc.badgeText}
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

      {/* Error & Quota Diagnostics Log */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Server className="w-5 h-5 text-amber-600" />
              <span>API Diagnostics &amp; Quota Error Log ({gemini?.diagnostics?.length ?? 0})</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Recent Gemini API errors, missing key notices, quota limits, and connectivity logs.
            </p>
          </div>
          {(gemini?.diagnostics?.length ?? 0) > 0 && (
            <button
              type="button"
              onClick={() => void handleClearDiagnostics()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 text-xs font-bold cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Logs</span>
            </button>
          )}
        </div>

        {!gemini?.diagnostics?.length ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
            No API errors logged in this server session.
          </p>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {gemini.diagnostics.map((d) => (
              <div
                key={d.id}
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs space-y-1"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-extrabold text-rose-600 dark:text-rose-400">
                    [{d.service.toUpperCase()}] {d.errorCode} (HTTP {d.httpStatus})
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono">
                    {d.model} • {new Date(d.timestamp).toLocaleTimeString()}
                  </span>
                </div>
                <p className="text-slate-700 dark:text-slate-300">{d.message}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
