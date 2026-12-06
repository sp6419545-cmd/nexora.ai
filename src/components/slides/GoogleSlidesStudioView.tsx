import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ExternalLink,
  FilePlus2,
  FolderSearch,
  Layers,
  Loader2,
  Plus,
  Presentation,
  RefreshCw,
  Replace,
  Search,
  Sparkles,
  Trash2,
  Unplug,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SUBJECTS } from '../../data/mockData';
import {
  appendSlideToGooglePresentation,
  clearWorkspaceAccessToken,
  connectGoogleSlidesWorkspace,
  createGoogleStudyPresentation,
  generateAiStudySlideOutline,
  getGooglePresentationDetail,
  getWorkspaceAuthState,
  GoogleWorkspaceApiError,
  listGooglePresentations,
  replaceTextInGooglePresentation,
  subscribeWorkspaceAuth,
  trashGooglePresentationFile,
  type WorkspaceAuthState,
} from '../../services/googleSlidesService';
import type {
  DrivePresentationSummary,
  ParsedGooglePresentation,
  SlideDraftItem,
} from '../../utils/googleSlidesUtils';
import { parseSlideOutlineFromMarkdown } from '../../utils/googleSlidesUtils';

type StudioTab = 'builder' | 'library';

type PendingConfirmAction =
  | {
      kind: 'append_slide';
      presentationId: string;
      presentationTitle: string;
      slide: SlideDraftItem;
    }
  | {
      kind: 'replace_text';
      presentationId: string;
      presentationTitle: string;
      findText: string;
      replaceText: string;
      matchCase: boolean;
    }
  | {
      kind: 'trash_deck';
      presentationId: string;
      presentationTitle: string;
    };

const INITIAL_DRAFT_SLIDES: SlideDraftItem[] = [
  {
    id: 'draft_1',
    title: 'Core Concept Overview',
    bullets: [
      'State the main law or definition clearly',
      'List standard SI units and symbols',
      'Highlight key exam conditions and assumptions',
    ],
  },
  {
    id: 'draft_2',
    title: 'Formulas & Solved Example',
    bullets: [
      'Write the primary governing equation',
      'Walk through a step-by-step numerical calculation',
      'Note common unit conversion pitfalls',
    ],
  },
  {
    id: 'draft_3',
    title: 'Quick Revision Summary',
    bullets: [
      'Three high-yield takeaways for fast review',
      'Practice prompt for active recall',
    ],
  },
];

const GoogleLogoIcon: React.FC = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" className="shrink-0">
    <path
      fill="#4285F4"
      d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z"
    />
    <path
      fill="#34A853"
      d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z"
    />
    <path
      fill="#FBBC05"
      d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z"
    />
    <path
      fill="#EA4335"
      d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z"
    />
  </svg>
);

export const GoogleSlidesStudioView: React.FC = () => {
  const { activeClass, pendingSlidesDraft, setPendingSlidesDraft } = useApp();

  const [workspaceAuth, setWorkspaceAuth] = useState<WorkspaceAuthState>(() =>
    getWorkspaceAuthState()
  );
  const [activeTab, setActiveTab] = useState<StudioTab>('builder');
  const [connecting, setConnecting] = useState(false);

  // Builder state
  const [deckTitle, setDeckTitle] = useState('ICSE Study Deck: Laws of Motion');
  const [deckSubtitle, setDeckSubtitle] = useState('Prepared in NEXORA AI · Study Presentation');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('physics');
  const [slideCountTarget, setSlideCountTarget] = useState<number>(5);
  const [sourceNotes, setSourceNotes] = useState('');
  const [draftSlides, setDraftSlides] = useState<SlideDraftItem[]>(INITIAL_DRAFT_SLIDES);
  const [selectedDraftIndex, setSelectedDraftIndex] = useState(0);
  const [generatingOutline, setGeneratingOutline] = useState(false);
  const [creatingDeck, setCreatingDeck] = useState(false);

  // Drive & Slides library state
  const [searchQuery, setSearchQuery] = useState('');
  const [presentations, setPresentations] = useState<DrivePresentationSummary[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [selectedDeck, setSelectedDeck] = useState<ParsedGooglePresentation | null>(null);
  const [loadingDeck, setLoadingDeck] = useState(false);
  const [selectedSlideIndex, setSelectedSlideIndex] = useState(0);

  // Existing deck mutation forms (always gated by confirmation dialog)
  const [appendTitle, setAppendTitle] = useState('');
  const [appendBulletsText, setAppendBulletsText] = useState('');
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [matchCase, setMatchCase] = useState(false);

  // Confirmation modal & status messaging
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmAction | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusSuccess, setStatusSuccess] = useState<{
    message: string;
    webUrl?: string;
  } | null>(null);

  useEffect(() => {
    const unsub = subscribeWorkspaceAuth((next) => {
      setWorkspaceAuth(next);
    });
    return unsub;
  }, []);

  // Preload handoff draft from AI Study Workspace when provided
  useEffect(() => {
    if (!pendingSlidesDraft) return;
    const cleanTitle = pendingSlidesDraft.title.trim() || 'NEXORA Study Deck';
    setDeckTitle(cleanTitle);
    if (pendingSlidesDraft.subjectId) {
      setSelectedSubjectId(pendingSlidesDraft.subjectId);
    }
    setSourceNotes(pendingSlidesDraft.sourceText || '');
    const parsed = parseSlideOutlineFromMarkdown(
      cleanTitle,
      pendingSlidesDraft.sourceText || ''
    );
    if (parsed.length > 0) {
      setDraftSlides(parsed);
      setSelectedDraftIndex(0);
    }
    setActiveTab('builder');
    setStatusSuccess({
      message: `Loaded "${cleanTitle}" into the Google Slides deck builder.`,
    });
    setPendingSlidesDraft(null);
  }, [pendingSlidesDraft, setPendingSlidesDraft]);

  const loadDecks = useCallback(async (queryText?: string) => {
    setLoadingList(true);
    setStatusError(null);
    try {
      const files = await listGooglePresentations(queryText);
      setPresentations(files);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to fetch presentations from Google Drive.';
      setStatusError(msg);
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    if (workspaceAuth.connected && activeTab === 'library') {
      void loadDecks(searchQuery);
    }
  }, [workspaceAuth.connected, activeTab, loadDecks]);

  const handleConnectGoogle = async () => {
    setConnecting(true);
    setStatusError(null);
    setStatusSuccess(null);
    try {
      const state = await connectGoogleSlidesWorkspace();
      setStatusSuccess({
        message: state.accountEmail
          ? `Connected Google Slides for ${state.accountEmail}.`
          : 'Connected Google Slides workspace.',
      });
      if (activeTab === 'library') {
        void loadDecks(searchQuery);
      }
    } catch (err: any) {
      if (err?.code === 'auth/popup-closed-by-user') {
        setStatusError('Google sign-in popup was closed before completing authorization.');
      } else if (err?.code === 'auth/popup-blocked') {
        setStatusError(
          'Your browser blocked the Google sign-in popup. Allow popups for this site and retry.'
        );
      } else {
        setStatusError(
          err instanceof Error ? err.message : 'Could not connect Google Slides account.'
        );
      }
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = () => {
    clearWorkspaceAccessToken();
    setPresentations([]);
    setSelectedDeck(null);
    setStatusSuccess({
      message: 'Disconnected Google Slides session from memory.',
    });
    setStatusError(null);
  };

  const handleOpenPresentation = async (presentationId: string) => {
    setLoadingDeck(true);
    setStatusError(null);
    try {
      const parsed = await getGooglePresentationDetail(presentationId);
      setSelectedDeck(parsed);
      setSelectedSlideIndex(0);
    } catch (err) {
      setStatusError(
        err instanceof Error ? err.message : 'Could not load presentation slides.'
      );
    } finally {
      setLoadingDeck(false);
    }
  };

  const handleGenerateAiOutline = async () => {
    if (!deckTitle.trim()) {
      setStatusError('Enter a topic or presentation title before generating slides.');
      return;
    }
    setGeneratingOutline(true);
    setStatusError(null);
    setStatusSuccess(null);
    try {
      const res = await generateAiStudySlideOutline({
        topic: deckTitle,
        subjectId: selectedSubjectId,
        classLevel: activeClass || '8',
        sourceNotes,
        slideCount: slideCountTarget,
      });
      setDraftSlides(res.slides);
      setSelectedDraftIndex(0);
      setStatusSuccess({
        message: `Generated ${res.slides.length} structured slides with Gemini (${res.model}).`,
      });
    } catch (err) {
      setStatusError(
        err instanceof Error ? err.message : 'Could not generate AI slide outline.'
      );
    } finally {
      setGeneratingOutline(false);
    }
  };

  const handleCreateInGoogleSlides = async () => {
    if (!deckTitle.trim()) {
      setStatusError('Please enter a presentation title.');
      return;
    }
    if (draftSlides.length === 0) {
      setStatusError('Add at least one slide before creating a presentation.');
      return;
    }

    setStatusError(null);
    setStatusSuccess(null);

    if (!workspaceAuth.connected) {
      await handleConnectGoogle();
      if (!getWorkspaceAuthState().connected) {
        return;
      }
    }

    setCreatingDeck(true);
    try {
      const created = await createGoogleStudyPresentation({
        title: deckTitle,
        subtitle: deckSubtitle,
        slides: draftSlides,
      });
      setSelectedDeck(created);
      setSelectedSlideIndex(0);
      setActiveTab('library');
      setStatusSuccess({
        message: `Created "${created.title}" in your Google Drive (${created.slideCount} slides).`,
        webUrl: created.webUrl,
      });
      void loadDecks(searchQuery);
    } catch (err) {
      if (err instanceof GoogleWorkspaceApiError && err.needsAuth) {
        setStatusError(err.message);
      } else {
        setStatusError(
          err instanceof Error
            ? err.message
            : 'Failed to create Google Slides presentation.'
        );
      }
    } finally {
      setCreatingDeck(false);
    }
  };

  const updateDraftSlide = (index: number, patch: Partial<SlideDraftItem>) => {
    setDraftSlides((prev) =>
      prev.map((slide, idx) => (idx === index ? { ...slide, ...patch } : slide))
    );
  };

  const addDraftSlide = () => {
    setDraftSlides((prev) => {
      const next: SlideDraftItem = {
        id: `draft_${Date.now()}`,
        title: `Slide ${prev.length + 1}: New Topic`,
        bullets: ['Key concept summary', 'Supporting example or formula'],
      };
      const updated = [...prev, next];
      setSelectedDraftIndex(updated.length - 1);
      return updated;
    });
  };

  const removeDraftSlide = (index: number) => {
    setDraftSlides((prev) => {
      if (prev.length <= 1) return prev;
      const updated = prev.filter((_, idx) => idx !== index);
      setSelectedDraftIndex((curr) => Math.min(curr, updated.length - 1));
      return updated;
    });
  };

  const moveDraftSlide = (index: number, direction: -1 | 1) => {
    setDraftSlides((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      setSelectedDraftIndex(target);
      return copy;
    });
  };

  const executeConfirmedAction = async () => {
    if (!pendingConfirm) return;
    setConfirmBusy(true);
    setStatusError(null);
    setStatusSuccess(null);

    try {
      if (pendingConfirm.kind === 'append_slide') {
        const updated = await appendSlideToGooglePresentation({
          presentationId: pendingConfirm.presentationId,
          slide: pendingConfirm.slide,
        });
        setSelectedDeck(updated);
        setSelectedSlideIndex(Math.max(0, updated.slides.length - 1));
        setAppendTitle('');
        setAppendBulletsText('');
        setStatusSuccess({
          message: `Added slide "${pendingConfirm.slide.title}" to "${updated.title}".`,
          webUrl: updated.webUrl,
        });
      } else if (pendingConfirm.kind === 'replace_text') {
        const result = await replaceTextInGooglePresentation({
          presentationId: pendingConfirm.presentationId,
          findText: pendingConfirm.findText,
          replaceText: pendingConfirm.replaceText,
          matchCase: pendingConfirm.matchCase,
        });
        setSelectedDeck(result.presentation);
        setFindText('');
        setReplaceText('');
        setStatusSuccess({
          message: `Replaced ${result.occurrencesChanged} occurrence(s) in "${result.presentation.title}".`,
          webUrl: result.presentation.webUrl,
        });
      } else if (pendingConfirm.kind === 'trash_deck') {
        await trashGooglePresentationFile(pendingConfirm.presentationId);
        setPresentations((prev) =>
          prev.filter((d) => d.id !== pendingConfirm.presentationId)
        );
        if (selectedDeck?.presentationId === pendingConfirm.presentationId) {
          setSelectedDeck(null);
        }
        setStatusSuccess({
          message: `Moved "${pendingConfirm.presentationTitle}" to Google Drive Trash.`,
        });
      }
      setPendingConfirm(null);
    } catch (err) {
      setStatusError(
        err instanceof Error ? err.message : 'Google Slides update could not be completed.'
      );
      setPendingConfirm(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  const activeDraftSlide = draftSlides[selectedDraftIndex] || draftSlides[0];
  const activeDeckSlide =
    selectedDeck && selectedDeck.slides.length > 0
      ? selectedDeck.slides[Math.min(selectedSlideIndex, selectedDeck.slides.length - 1)]
      : null;

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Presentation className="w-5 h-5" />
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
              Google Slides Studio
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Generate study presentations, browse your Google Drive slide decks, and edit slides directly.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {workspaceAuth.connected ? (
            <>
              <div className="text-xs text-slate-600 dark:text-slate-300 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">Connected</span>
                {workspaceAuth.accountEmail ? (
                  <>
                    <span className="mx-1.5 text-slate-400">·</span>
                    <span className="font-medium">{workspaceAuth.accountEmail}</span>
                  </>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => void loadDecks(searchQuery)}
                disabled={loadingList}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={handleDisconnect}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Unplug className="w-3.5 h-3.5" />
                <span>Disconnect</span>
              </button>
            </>
          ) : activeTab !== 'library' ? (
            <button
              type="button"
              data-testid="google-slides-connect-btn"
              disabled={connecting}
              onClick={() => void handleConnectGoogle()}
              className="inline-flex items-center gap-2.5 px-4 py-2 rounded-xl bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold shadow-xs whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              {connecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <GoogleLogoIcon />}
              <span>{connecting ? 'Connecting Google...' : 'Sign in with Google'}</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Mode Switch Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Google Slides Studio modes"
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'builder'}
            data-testid="slides-tab-builder"
            onClick={() => setActiveTab('builder')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'builder'
                ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-300 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>Create Study Deck</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'library'}
            data-testid="slides-tab-library"
            onClick={() => setActiveTab('library')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'library'
                ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-300 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <FolderSearch className="w-3.5 h-3.5" />
            <span>My Google Slides</span>
          </button>
        </div>

        <span className="text-xs text-slate-500 dark:text-slate-400">
          OAuth tokens remain in memory for this session only
        </span>
      </div>

      {/* Status Alerts */}
      {statusError && (
        <div
          role="alert"
          data-testid="slides-error-banner"
          className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-start gap-3 text-xs text-rose-900 dark:text-rose-200"
        >
          <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          <p className="font-medium leading-relaxed">{statusError}</p>
        </div>
      )}

      {statusSuccess && (
        <div
          role="status"
          data-testid="slides-success-banner"
          className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex flex-wrap items-center justify-between gap-3 text-xs text-emerald-900 dark:text-emerald-200"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="font-semibold">{statusSuccess.message}</span>
          </div>
          {statusSuccess.webUrl && (
            <a
              href={statusSuccess.webUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold whitespace-nowrap"
            >
              <span>Open in Google Slides</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      )}

      {/* TAB 1: STUDY DECK BUILDER */}
      {activeTab === 'builder' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Form & Slide Stack */}
          <div className="lg:col-span-5 space-y-5 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="slides-deck-title"
                  className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Presentation Title
                </label>
                <input
                  id="slides-deck-title"
                  type="text"
                  value={deckTitle}
                  onChange={(e) => setDeckTitle(e.target.value)}
                  placeholder="e.g. Electromagnetic Induction — ICSE Class 10"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label
                  htmlFor="slides-deck-subtitle"
                  className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Cover Subtitle
                </label>
                <input
                  id="slides-deck-subtitle"
                  type="text"
                  value={deckSubtitle}
                  onChange={(e) => setDeckSubtitle(e.target.value)}
                  placeholder="Class, chapter, or student name"
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="slides-subject-select"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Subject
                  </label>
                  <select
                    id="slides-subject-select"
                    value={selectedSubjectId}
                    onChange={(e) => setSelectedSubjectId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-500"
                  >
                    {SUBJECTS.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="slides-count-select"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    AI Slide Count
                  </label>
                  <select
                    id="slides-count-select"
                    value={slideCountTarget}
                    onChange={(e) => setSlideCountTarget(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums outline-none focus:border-indigo-500"
                  >
                    {[3, 5, 7, 10].map((count) => (
                      <option key={count} value={count}>
                        {count} Slides
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="slides-source-notes"
                  className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Source Notes or Instructions (Optional)
                </label>
                <textarea
                  id="slides-source-notes"
                  rows={2}
                  value={sourceNotes}
                  onChange={(e) => setSourceNotes(e.target.value)}
                  placeholder="Paste notes or specify key formulas to include in the generated outline..."
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-500"
                />
              </div>

              <button
                type="button"
                data-testid="slides-generate-outline-btn"
                disabled={generatingOutline}
                onClick={() => void handleGenerateAiOutline()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {generatingOutline ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4 text-amber-400" />
                )}
                <span>
                  {generatingOutline ? 'Drafting Slide Outline...' : 'Generate Slide Outline with Gemini'}
                </span>
              </button>
            </div>

            <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Content Slides ({draftSlides.length})
                </h2>
                <button
                  type="button"
                  data-testid="slides-add-draft-btn"
                  onClick={addDraftSlide}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-xs font-bold hover:bg-indigo-100 dark:hover:bg-indigo-900/50 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Slide</span>
                </button>
              </div>

              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {draftSlides.map((slide, idx) => {
                  const isSelected = idx === selectedDraftIndex;
                  return (
                    <div
                      key={slide.id}
                      className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border transition-colors ${
                        isSelected
                          ? 'bg-indigo-50/80 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700'
                          : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedDraftIndex(idx)}
                        className="flex-1 text-left min-w-0 cursor-pointer"
                      >
                        <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                          <span className="tabular-nums text-indigo-600 dark:text-indigo-400 mr-1.5">
                            {idx + 1}.
                          </span>
                          {slide.title}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {slide.bullets.length} bullet point{slide.bullets.length === 1 ? '' : 's'}
                        </p>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveDraftSlide(idx, -1)}
                          disabled={idx === 0}
                          aria-label={`Move slide ${idx + 1} up`}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveDraftSlide(idx, 1)}
                          disabled={idx === draftSlides.length - 1}
                          aria-label={`Move slide ${idx + 1} down`}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeDraftSlide(idx)}
                          disabled={draftSlides.length <= 1}
                          aria-label={`Delete slide ${idx + 1}`}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-100 dark:hover:bg-rose-950/50 disabled:opacity-30 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              data-testid="slides-create-google-deck-btn"
              disabled={creatingDeck || connecting}
              onClick={() => void handleCreateInGoogleSlides()}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold shadow-sm cursor-pointer disabled:opacity-50"
            >
              {creatingDeck ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Presentation className="w-4 h-4" />
              )}
              <span>
                {creatingDeck
                  ? 'Creating in Google Slides...'
                  : workspaceAuth.connected
                  ? 'Create Presentation in Google Slides'
                  : 'Connect Google & Create Presentation'}
              </span>
            </button>
          </div>

          {/* Right Live Slide Editor & 16:9 Stage */}
          <div className="lg:col-span-7 space-y-5">
            {activeDraftSlide && (
              <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Slide {selectedDraftIndex + 1} Preview &amp; Content
                  </h2>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    16:9 Widescreen · Cover + {draftSlides.length} slides
                  </span>
                </div>

                {/* 16:9 Visual Slide Stage */}
                <div className="aspect-video w-full rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 flex flex-col justify-between">
                  <div className="space-y-4">
                    <div className="pb-3 border-b border-slate-200 dark:border-slate-800">
                      <h3 className="text-base sm:text-xl font-extrabold text-slate-900 dark:text-slate-100">
                        {activeDraftSlide.title || 'Untitled Slide'}
                      </h3>
                    </div>
                    <ul className="space-y-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                      {activeDraftSlide.bullets.map((bullet, bIdx) => (
                        <li key={bIdx} className="flex items-start gap-2.5">
                          <span className="text-indigo-600 dark:text-indigo-400 font-bold">•</span>
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-400 pt-3 border-t border-slate-200/70 dark:border-slate-800/70">
                    <span className="truncate">{deckTitle || 'NEXORA Study Deck'}</span>
                    <span className="tabular-nums shrink-0">
                      Slide {selectedDraftIndex + 2} / {draftSlides.length + 1}
                    </span>
                  </div>
                </div>

                {/* Inline Slide Editor Fields */}
                <div className="grid grid-cols-1 gap-3 pt-1">
                  <div>
                    <label
                      htmlFor="draft-slide-heading"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Slide Heading
                    </label>
                    <input
                      id="draft-slide-heading"
                      type="text"
                      value={activeDraftSlide.title}
                      onChange={(e) =>
                        updateDraftSlide(selectedDraftIndex, { title: e.target.value })
                      }
                      className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="draft-slide-bullets"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Slide Bullet Points (one per line)
                    </label>
                    <textarea
                      id="draft-slide-bullets"
                      rows={4}
                      value={activeDraftSlide.bullets.join('\n')}
                      onChange={(e) =>
                        updateDraftSlide(selectedDraftIndex, {
                          bullets: e.target.value.split('\n'),
                        })
                      }
                      className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: MY GOOGLE SLIDES LIBRARY & EDITOR */}
      {activeTab === 'library' && (
        <>
          {!workspaceAuth.connected ? (
            <div
              data-testid="slides-auth-gate-card"
              className="max-w-2xl mx-auto p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-4"
            >
              <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
                <Layers className="w-6 h-6" />
              </div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
                Connect Google Slides to Browse Your Decks
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                Sign in with your Google account to view presentations from Google Drive, inspect slide content and speaker notes, or append new study slides.
              </p>
              <div className="pt-2 flex justify-center">
                <button
                  type="button"
                  data-testid="google-slides-library-signin-btn"
                  disabled={connecting}
                  onClick={() => void handleConnectGoogle()}
                  className="inline-flex items-center gap-3 px-5 py-2.5 rounded-xl bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-bold shadow-xs cursor-pointer disabled:opacity-60"
                >
                  {connecting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <GoogleLogoIcon />
                  )}
                  <span>{connecting ? 'Connecting...' : 'Sign in with Google'}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Drive Presentations List */}
              <div className="lg:col-span-4 space-y-4 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void loadDecks(searchQuery);
                  }}
                  className="flex items-center gap-2"
                >
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      aria-label="Search Google Slides decks"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search presentations..."
                      className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-500"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loadingList}
                    className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    Search
                  </button>
                </form>

                {loadingList ? (
                  <div className="py-10 text-center space-y-2 text-xs text-slate-500">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto text-indigo-600" />
                    <p>Loading presentations from Google Drive...</p>
                  </div>
                ) : presentations.length === 0 ? (
                  <div className="py-8 text-center space-y-3 text-xs text-slate-500 dark:text-slate-400">
                    <p>No Google Slides presentations found matching your filter.</p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('builder')}
                      className="px-3.5 py-2 rounded-xl bg-indigo-600 text-white font-bold cursor-pointer"
                    >
                      Create Study Deck
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                    {presentations.map((deck) => {
                      const active = selectedDeck?.presentationId === deck.id;
                      const formattedDate = deck.modifiedTime
                        ? new Date(deck.modifiedTime).toLocaleDateString()
                        : 'Recent';
                      return (
                        <div
                          key={deck.id}
                          className={`p-3 rounded-xl border transition-colors ${
                            active
                              ? 'bg-indigo-50/80 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700'
                              : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => void handleOpenPresentation(deck.id)}
                              className="flex-1 text-left min-w-0 cursor-pointer"
                            >
                              <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                                {deck.name}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                                Updated {formattedDate}
                                {deck.ownerName ? ` · ${deck.ownerName}` : ''}
                              </p>
                            </button>
                            <a
                              href={deck.webViewLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Open ${deck.name} in Google Slides`}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-300 hover:bg-white dark:hover:bg-slate-800 shrink-0"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Deck Inspector & Editor */}
              <div className="lg:col-span-8 space-y-5">
                {loadingDeck ? (
                  <div className="p-12 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-2 text-xs text-slate-500">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto text-indigo-600" />
                    <p>Loading Google Slides content...</p>
                  </div>
                ) : !selectedDeck ? (
                  <div className="p-12 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-2">
                    <Presentation className="w-8 h-8 text-slate-400 mx-auto" />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Select a Presentation
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Choose any presentation on the left to preview slides, read speaker notes, or append new study slides.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-5 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                      <div>
                        <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100">
                          {selectedDeck.title}
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {selectedDeck.slideCount} slides
                          {selectedDeck.locale ? ` · ${selectedDeck.locale}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={selectedDeck.webUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold whitespace-nowrap"
                        >
                          <span>Open in Google Slides</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingConfirm({
                              kind: 'trash_deck',
                              presentationId: selectedDeck.presentationId,
                              presentationTitle: selectedDeck.title,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-bold whitespace-nowrap cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Move to Trash</span>
                        </button>
                      </div>
                    </div>

                    {/* Slide Selector Strip */}
                    {selectedDeck.slides.length > 0 && (
                      <div className="flex items-center gap-2 overflow-x-auto pb-1">
                        {selectedDeck.slides.map((slide, idx) => (
                          <button
                            key={slide.objectId}
                            type="button"
                            onClick={() => setSelectedSlideIndex(idx)}
                            className={`px-3 py-2 rounded-xl border text-left shrink-0 max-w-[180px] cursor-pointer ${
                              idx === selectedSlideIndex
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <div className="text-[10px] font-bold opacity-80 tabular-nums">
                              Slide {idx + 1}
                            </div>
                            <div className="text-xs font-bold truncate">{slide.title}</div>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Active Slide Stage */}
                    {activeDeckSlide && (
                      <div className="space-y-3">
                        <div className="aspect-video w-full rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 flex flex-col justify-between">
                          <div className="space-y-4 overflow-y-auto">
                            <h3 className="text-base sm:text-xl font-extrabold text-slate-900 dark:text-slate-100 border-b border-slate-200 dark:border-slate-800 pb-3">
                              {activeDeckSlide.title}
                            </h3>
                            {activeDeckSlide.bodyLines.length > 0 ? (
                              <ul className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                                {activeDeckSlide.bodyLines.map((line, i) => (
                                  <li key={i} className="leading-relaxed">
                                    {line}
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <p className="text-xs text-slate-400 italic">
                                This slide contains visual shapes, images, or layout elements without plain text boxes.
                              </p>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 pt-3 border-t border-slate-200/70 dark:border-slate-800/70 flex justify-between">
                            <span>{selectedDeck.title}</span>
                            <span className="tabular-nums">
                              Slide {activeDeckSlide.index + 1} / {selectedDeck.slideCount}
                            </span>
                          </div>
                        </div>

                        {activeDeckSlide.speakerNotes && (
                          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                            <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                              Speaker Notes
                            </p>
                            <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                              {activeDeckSlide.speakerNotes}
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Mutating Actions (Gated by Explicit Confirmation Modal) */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-200 dark:border-slate-800">
                      <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-2.5">
                        <h4 className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                          Append New Slide to Deck
                        </h4>
                        <input
                          type="text"
                          value={appendTitle}
                          onChange={(e) => setAppendTitle(e.target.value)}
                          placeholder="New slide title"
                          className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 outline-none"
                        />
                        <textarea
                          rows={2}
                          value={appendBulletsText}
                          onChange={(e) => setAppendBulletsText(e.target.value)}
                          placeholder="Bullet points (one per line)"
                          className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 outline-none"
                        />
                        <button
                          type="button"
                          disabled={!appendTitle.trim()}
                          onClick={() =>
                            setPendingConfirm({
                              kind: 'append_slide',
                              presentationId: selectedDeck.presentationId,
                              presentationTitle: selectedDeck.title,
                              slide: {
                                id: `append_${Date.now()}`,
                                title: appendTitle.trim(),
                                bullets: appendBulletsText
                                  .split('\n')
                                  .map((l) => l.trim())
                                  .filter(Boolean),
                              },
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Slide to Presentation</span>
                        </button>
                      </div>

                      <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-2.5">
                        <h4 className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                          Find &amp; Replace Across Deck
                        </h4>
                        <input
                          type="text"
                          value={findText}
                          onChange={(e) => setFindText(e.target.value)}
                          placeholder="Text to find"
                          className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 outline-none"
                        />
                        <input
                          type="text"
                          value={replaceText}
                          onChange={(e) => setReplaceText(e.target.value)}
                          placeholder="Replacement text"
                          className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 outline-none"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={matchCase}
                              onChange={(e) => setMatchCase(e.target.checked)}
                            />
                            <span>Match case</span>
                          </label>
                          <button
                            type="button"
                            disabled={!findText.trim()}
                            onClick={() =>
                              setPendingConfirm({
                                kind: 'replace_text',
                                presentationId: selectedDeck.presentationId,
                                presentationTitle: selectedDeck.title,
                                findText,
                                replaceText,
                                matchCase,
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            <Replace className="w-3.5 h-3.5" />
                            <span>Replace Text</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* Mandatory Explicit Confirmation Modal for Mutating/Deleting Operations */}
      {pendingConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="slides-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
        >
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-6 shadow-2xl space-y-4">
            <h3
              id="slides-confirm-title"
              className="text-base font-extrabold text-slate-900 dark:text-slate-100"
            >
              {pendingConfirm.kind === 'trash_deck'
                ? 'Move Presentation to Trash?'
                : pendingConfirm.kind === 'replace_text'
                ? 'Confirm Deck Text Replacement'
                : 'Confirm Adding Slide'}
            </h3>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {pendingConfirm.kind === 'trash_deck' &&
                `This will move "${pendingConfirm.presentationTitle}" to your Google Drive Trash. You can restore it from Drive Trash if needed.`}
              {pendingConfirm.kind === 'append_slide' &&
                `This will append a new slide titled "${pendingConfirm.slide.title}" to your Google Slides presentation "${pendingConfirm.presentationTitle}".`}
              {pendingConfirm.kind === 'replace_text' &&
                `This will replace all occurrences of "${pendingConfirm.findText}" with "${pendingConfirm.replaceText}" in "${pendingConfirm.presentationTitle}".`}
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setPendingConfirm(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => void executeConfirmedAction()}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white cursor-pointer disabled:opacity-50 ${
                  pendingConfirm.kind === 'trash_deck'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-indigo-600 hover:bg-indigo-700'
                }`}
              >
                {confirmBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {pendingConfirm.kind === 'trash_deck' ? 'Confirm Move to Trash' : 'Confirm Update'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
