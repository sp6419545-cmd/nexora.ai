import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  FileText,
  FolderHeart,
  Layers,
  Loader2,
  RotateCcw,
  Save,
  Shuffle,
  Sparkles,
  Upload,
  AlertTriangle,
  Eye,
  Plus,
  Trash2,
  FileDown,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { CHAPTERS_DATA, SUBJECTS } from '../../data/mockData';
import type { FlashcardDeck, FlashcardItem, FlashcardMastery, SubjectId } from '../../types';
import {
  computeDeckMasteryStats,
  generateOfflineFlashcardsFromSource,
  sanitizeFlashcardItems,
} from '../../utils/flashcardUtils';
import { ingestDocumentFileInChunks } from '../../utils/bookIntelligence';
import { generateGeminiFlashcards, GeminiClientApiError } from '../../services/geminiAiService';
import { MathRenderer } from '../common/MathRenderer';
import { formatAcademicLevelLabel } from '../../utils/chatPromptBuilder';
import { buildExportFileName, buildMultiPageStudyPdfBlob } from '../../utils/chatExportUtils';
import { WORKSPACE_FLASHCARD_COUNTS } from '../../utils/workspaceHelpers';

interface FlashcardDeckPlayerProps {
  deck: FlashcardDeck;
  onUpdateDeck: (updated: FlashcardDeck) => void;
  onSaveDeck?: (deckToSave: FlashcardDeck) => Promise<void>;
  saving?: boolean;
  savedNotice?: string | null;
  onOpenLibrary?: () => void;
}

export const FlashcardDeckPlayer: React.FC<FlashcardDeckPlayerProps> = ({
  deck,
  onUpdateDeck,
  onSaveDeck,
  saving = false,
  savedNotice,
  onOpenLibrary,
}) => {
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [isFlipped, setIsFlipped] = useState<boolean>(false);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [editFront, setEditFront] = useState<string>('');
  const [editBack, setEditBack] = useState<string>('');
  const [editHint, setEditHint] = useState<string>('');
  const [showAddCard, setShowAddCard] = useState<boolean>(false);
  const [newFront, setNewFront] = useState<string>('');
  const [newBack, setNewBack] = useState<string>('');

  const safeIndex = Math.min(currentIndex, Math.max(0, deck.cards.length - 1));
  const currentCard = deck.cards[safeIndex];
  const stats = useMemo(() => computeDeckMasteryStats(deck), [deck]);

  if (!currentCard) {
    return null;
  }

  const goPrev = () => {
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev <= 0 ? deck.cards.length - 1 : prev - 1));
  };

  const goNext = () => {
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev >= deck.cards.length - 1 ? 0 : prev + 1));
  };

  const shuffleCards = () => {
    const copy = [...deck.cards];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    setIsFlipped(false);
    setCurrentIndex(0);
    onUpdateDeck({
      ...deck,
      cards: copy,
      updatedAt: new Date().toISOString(),
      updatedAtMs: Date.now(),
    });
  };

  const setMastery = (cardId: string, mastery: FlashcardMastery) => {
    const nextCards = deck.cards.map((c) => (c.id === cardId ? { ...c, mastery } : c));
    onUpdateDeck({
      ...deck,
      cards: nextCards,
      updatedAt: new Date().toISOString(),
      updatedAtMs: Date.now(),
    });
  };

  const startEdit = (card: FlashcardItem) => {
    setEditingCardId(card.id);
    setEditFront(card.front);
    setEditBack(card.back);
    setEditHint(card.hint || '');
  };

  const commitEdit = () => {
    if (!editingCardId) return;
    const f = editFront.trim();
    const b = editBack.trim();
    if (!f || !b) return;
    const nextCards = deck.cards.map((c) =>
      c.id === editingCardId
        ? {
            ...c,
            front: f.slice(0, 260),
            back: b.slice(0, 650),
            ...(editHint.trim() ? { hint: editHint.trim().slice(0, 180) } : { hint: undefined }),
          }
        : c
    );
    onUpdateDeck({
      ...deck,
      cards: nextCards,
      updatedAt: new Date().toISOString(),
      updatedAtMs: Date.now(),
    });
    setEditingCardId(null);
  };

  const handleAddCard = () => {
    const f = newFront.trim();
    const b = newBack.trim();
    if (f.length < 3 || b.length < 2) return;
    const added = sanitizeFlashcardItems([
      ...deck.cards,
      { front: f, back: b, mastery: 'new' },
    ]);
    onUpdateDeck({
      ...deck,
      cards: added,
      updatedAt: new Date().toISOString(),
      updatedAtMs: Date.now(),
    });
    setNewFront('');
    setNewBack('');
    setShowAddCard(false);
    setCurrentIndex(added.length - 1);
    setIsFlipped(false);
  };

  const handleRemoveCard = (cardId: string) => {
    if (deck.cards.length <= 1) return;
    const nextCards = deck.cards.filter((c) => c.id !== cardId);
    onUpdateDeck({
      ...deck,
      cards: nextCards,
      updatedAt: new Date().toISOString(),
      updatedAtMs: Date.now(),
    });
    setCurrentIndex((prev) => Math.max(0, Math.min(prev, nextCards.length - 1)));
    setIsFlipped(false);
  };

  const handleExportDeckPdf = () => {
    const sections = deck.cards.map((card, idx) => ({
      heading: `Flashcard ${idx + 1}: ${card.front}`,
      lines: [
        { text: `Answer / Definition: ${card.back}`, isBullet: true },
        ...(card.hint ? [{ text: `Hint: ${card.hint}`, isHighlight: true }] : []),
      ],
      accentType: 'topic' as const,
    }));
    const blob = buildMultiPageStudyPdfBlob({
      title: deck.title,
      subtitle: `${deck.sourceLabel} • ${deck.cards.length} Active-Recall Flashcards`,
      badge: 'NEXORA FLASHCARD DECK',
      metaLine: `Class ${deck.classLevel} | Subject: ${deck.subjectId} | Cards: ${deck.cards.length}`,
      sections,
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = buildExportFileName(deck.title, 'pdf', 'flashcards');
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-4" data-testid="flashcard-deck-player">
      {/* Top Deck Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                deck.generatorMode === 'gemini'
                  ? 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                  : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {deck.generatorMode === 'gemini' ? 'Gemini AI Deck' : 'Offline Study Deck'}
            </span>
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
              Card {safeIndex + 1} / {stats.total} • {stats.masteryPercent}% Mastered
            </span>
          </div>
          <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100 mt-1 truncate">
            {deck.title}
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={shuffleCards}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>Shuffle</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAddCard((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Card</span>
          </button>
          <button
            type="button"
            data-testid="flashcard-export-pdf-btn"
            onClick={handleExportDeckPdf}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold hover:bg-emerald-100 cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>Export PDF</span>
          </button>
          {onSaveDeck && (
            <button
              type="button"
              data-testid="flashcard-save-library-btn"
              disabled={saving}
              onClick={() => void onSaveDeck(deck)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-bold shadow-sm cursor-pointer"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>{saving ? 'Saving...' : 'Save to Personal Study Library'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Mastery Progress Bar */}
      <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
        <div
          className="h-full bg-emerald-500 transition-all duration-300"
          style={{ width: `${stats.total > 0 ? (stats.mastered / stats.total) * 100 : 0}%` }}
        />
        <div
          className="h-full bg-amber-400 transition-all duration-300"
          style={{ width: `${stats.total > 0 ? (stats.learning / stats.total) * 100 : 0}%` }}
        />
      </div>

      {savedNotice && (
        <div
          data-testid="flashcard-saved-notice"
          className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-800 dark:text-emerald-200"
        >
          <span className="inline-flex items-center gap-1.5 font-bold">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            {savedNotice}
          </span>
          {onOpenLibrary && (
            <button
              type="button"
              onClick={onOpenLibrary}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
            >
              <FolderHeart className="w-3.5 h-3.5" />
              <span>Open Study Library</span>
            </button>
          )}
        </div>
      )}

      {showAddCard && (
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2.5">
          <p className="text-xs font-bold text-slate-700 dark:text-slate-200">Add Custom Flashcard</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              value={newFront}
              onChange={(e) => setNewFront(e.target.value)}
              placeholder="Front: Question or Term..."
              className="w-full text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 outline-none text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={newBack}
              onChange={(e) => setNewBack(e.target.value)}
              placeholder="Back: Answer or Definition..."
              className="w-full text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 outline-none text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddCard(false)}
              className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-500 hover:text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleAddCard}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold cursor-pointer"
            >
              Add to Deck
            </button>
          </div>
        </div>
      )}

      {/* Interactive Flip Card */}
      {editingCardId === currentCard.id ? (
        <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-indigo-300 dark:border-indigo-700 space-y-3">
          <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400">Edit Card #{safeIndex + 1}</div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">Front (Question / Term)</label>
            <textarea
              rows={2}
              value={editFront}
              onChange={(e) => setEditFront(e.target.value)}
              className="w-full text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 outline-none text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">Back (Answer / Definition)</label>
            <textarea
              rows={3}
              value={editBack}
              onChange={(e) => setEditBack(e.target.value)}
              className="w-full text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 outline-none text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">Hint (Optional)</label>
            <input
              type="text"
              value={editHint}
              onChange={(e) => setEditHint(e.target.value)}
              className="w-full text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 outline-none text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingCardId(null)}
              className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={commitEdit}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold cursor-pointer"
            >
              Apply Changes
            </button>
          </div>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={0}
          data-testid="flashcard-card-face"
          onClick={() => setIsFlipped((prev) => !prev)}
          onKeyDown={(e) => {
            if (e.key === ' ' || e.key === 'Enter') {
              e.preventDefault();
              setIsFlipped((prev) => !prev);
            } else if (e.key === 'ArrowRight') {
              goNext();
            } else if (e.key === 'ArrowLeft') {
              goPrev();
            }
          }}
          className={`min-h-[220px] sm:min-h-[250px] p-6 sm:p-8 rounded-2xl border-2 transition-all cursor-pointer flex flex-col justify-between select-none ${
            isFlipped
              ? 'bg-gradient-to-br from-emerald-50 via-white to-teal-50 dark:from-emerald-950/40 dark:via-slate-900 dark:to-teal-950/30 border-emerald-400 dark:border-emerald-700 shadow-lg'
              : 'bg-gradient-to-br from-indigo-50 via-white to-purple-50 dark:from-indigo-950/40 dark:via-slate-900 dark:to-purple-950/30 border-indigo-300 dark:border-indigo-700 shadow-md'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold uppercase tracking-wider ${
                isFlipped
                  ? 'bg-emerald-600 text-white'
                  : 'bg-indigo-600 text-white'
              }`}
            >
              {isFlipped ? 'Back • Answer / Definition' : 'Front • Question / Term'}
            </span>
            <span
              className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase ${
                currentCard.mastery === 'mastered'
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                  : currentCard.mastery === 'learning'
                    ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                    : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {currentCard.mastery}
            </span>
          </div>

          <div className="my-5 text-center space-y-3">
            <div className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 leading-relaxed">
              <MathRenderer content={isFlipped ? currentCard.back : currentCard.front} />
            </div>
            {!isFlipped && currentCard.hint && (
              <p className="text-xs text-slate-500 dark:text-slate-400 italic">
                Hint: {currentCard.hint}
              </p>
            )}
          </div>

          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <span>Click card or press Space to flip</span>
            <span className="inline-flex items-center gap-1 font-bold text-indigo-600 dark:text-indigo-400">
              <Eye className="w-3.5 h-3.5" />
              {isFlipped ? 'Show Front' : 'Reveal Answer'}
            </span>
          </div>
        </div>
      )}

      {/* Navigation + Mastery Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={goPrev}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Prev</span>
          </button>
          <button
            type="button"
            data-testid="flashcard-flip-btn"
            onClick={() => setIsFlipped((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-xs font-bold text-indigo-700 dark:text-indigo-300 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{isFlipped ? 'Flip to Question' : 'Flip to Answer'}</span>
          </button>
          <button
            type="button"
            onClick={goNext}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <span>Next</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMastery(currentCard.id, 'learning')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
              currentCard.mastery === 'learning'
                ? 'bg-amber-500 text-white border-amber-500'
                : 'bg-white dark:bg-slate-800 text-amber-600 dark:text-amber-300 border-amber-200 dark:border-amber-800'
            }`}
          >
            Needs Review
          </button>
          <button
            type="button"
            onClick={() => {
              setMastery(currentCard.id, 'mastered');
              if (safeIndex < deck.cards.length - 1) {
                setIsFlipped(false);
                setCurrentIndex(safeIndex + 1);
              }
            }}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
              currentCard.mastery === 'mastered'
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
            }`}
          >
            <Check className="w-3.5 h-3.5" />
            <span>Mastered</span>
          </button>
          <button
            type="button"
            onClick={() => startEdit(currentCard)}
            aria-label="Edit flashcard"
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          {deck.cards.length > 1 && (
            <button
              type="button"
              onClick={() => handleRemoveCard(currentCard.id)}
              aria-label="Delete flashcard"
              className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 text-rose-600 dark:text-rose-400 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Card Index Strip */}
      <div className="flex flex-wrap gap-1.5 pt-2">
        {deck.cards.map((card, idx) => (
          <button
            key={card.id}
            type="button"
            onClick={() => {
              setCurrentIndex(idx);
              setIsFlipped(false);
            }}
            className={`w-7 h-7 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
              idx === safeIndex
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                : card.mastery === 'mastered'
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                  : card.mastery === 'learning'
                    ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-800'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            }`}
          >
            {idx + 1}
          </button>
        ))}
      </div>
    </div>
  );
};

interface FlashcardStudioPanelProps {
  initialSubject?: SubjectId;
  initialChapter?: string;
}

export const FlashcardStudioPanel: React.FC<FlashcardStudioPanelProps> = ({
  initialSubject,
  initialChapter,
}) => {
  const {
    user,
    activeClass,
    selectedSubjectId,
    flashcardDecks,
    saveFlashcardDeck,
    awardXp,
    setActiveView,
  } = useApp();

  const [sourceMode, setSourceMode] = useState<'chapter' | 'notes'>('chapter');
  const [subjectId, setSubjectId] = useState<string>(initialSubject || selectedSubjectId || 'physics');

  const chaptersForSubject = useMemo(
    () =>
      CHAPTERS_DATA.filter(
        (c) =>
          c.subjectId === subjectId &&
          (c.classLevel === activeClass || activeClass === 'jee_prep' || activeClass === 'jee_foundation')
      ),
    [subjectId, activeClass]
  );

  const fallbackChapters = useMemo(
    () => CHAPTERS_DATA.filter((c) => c.subjectId === subjectId),
    [subjectId]
  );

  const chapterOptions = chaptersForSubject.length > 0 ? chaptersForSubject : fallbackChapters;

  const [selectedChapterId, setSelectedChapterId] = useState<string>(
    chapterOptions[0]?.id || ''
  );
  const [customChapterTitle, setCustomChapterTitle] = useState<string>(initialChapter || '');
  const [notesText, setNotesText] = useState<string>('');
  const [uploadedFileName, setUploadedFileName] = useState<string>('');
  const [extractingFile, setExtractingFile] = useState<boolean>(false);
  const [cardCount, setCardCount] = useState<number>(10);
  const [difficulty, setDifficulty] = useState<'Basic' | 'Intermediate' | 'Advanced' | 'JEE Advanced'>(
    'Intermediate'
  );
  const [deckTitleInput, setDeckTitleInput] = useState<string>('');

  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [activeDeck, setActiveDeck] = useState<FlashcardDeck | null>(null);
  const [isSavingDeck, setIsSavingDeck] = useState<boolean>(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const subjectLabel = SUBJECTS.find((s) => s.id === subjectId)?.name || subjectId;
  const selectedChapterObj =
    chapterOptions.find((c) => c.id === selectedChapterId) || chapterOptions[0];
  const resolvedChapterTitle =
    customChapterTitle.trim() || selectedChapterObj?.title || `${subjectLabel} Core Concepts`;

  const handleNotesFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setExtractingFile(true);
    setErrorBanner(null);
    setUploadedFileName(file.name);
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      if (ext === 'pdf') {
        const { chunks } = await ingestDocumentFileInChunks(file, {
          subjectId: subjectId as SubjectId,
          classLevel: activeClass,
          uploadedByUid: user.uid || user.id || 'student',
          sourceType: 'user_local',
        });
        const merged = chunks.map((c) => c.text).join('\n\n').slice(0, 12000);
        setNotesText(merged);
      } else {
        const text = await file.text();
        if (!text.trim()) {
          throw new Error('The uploaded notes file is empty.');
        }
        setNotesText(text.slice(0, 12000));
      }
      setSourceMode('notes');
    } catch (err: any) {
      setErrorBanner(err?.message || 'Could not extract text from uploaded notes file.');
    } finally {
      setExtractingFile(false);
    }
  };

  const buildChapterSourceText = (): string => {
    if (!selectedChapterObj) return notesText.trim();
    const parts: string[] = [`Chapter: ${selectedChapterObj.title}`];
    if (selectedChapterObj.description) parts.push(selectedChapterObj.description);
    selectedChapterObj.topics.forEach((t) => {
      parts.push(`Topic ${t.title}: ${t.shortNotes || t.content}`);
    });
    if (selectedChapterObj.formulaSheet?.length) {
      parts.push(`Formulas: ${selectedChapterObj.formulaSheet.join(' | ')}`);
    }
    return parts.join('\n').slice(0, 10000);
  };

  const handleGenerateAi = async () => {
    setErrorBanner(null);
    setSavedNotice(null);

    if (sourceMode === 'notes' && notesText.trim().length < 20) {
      setErrorBanner('Please paste study notes or upload a .txt / .md / .pdf file (at least 20 characters).');
      return;
    }

    setIsGenerating(true);
    try {
      const payloadSourceText =
        sourceMode === 'notes' ? notesText.trim() : buildChapterSourceText();
      const resp = await generateGeminiFlashcards({
        sourceType: uploadedFileName && sourceMode === 'notes' ? 'file' : sourceMode,
        subjectId,
        classLevel: formatAcademicLevelLabel(activeClass),
        chapterTitle: sourceMode === 'chapter' ? resolvedChapterTitle : uploadedFileName || undefined,
        notesText: payloadSourceText,
        difficulty,
        cardCount,
      });

      const nowIso = new Date().toISOString();
      const nowMs = Date.now();
      const mappedCards: FlashcardItem[] = resp.cards.map((c, idx) => ({
        id: `fc_${nowMs}_${idx}`,
        front: c.front,
        back: c.back,
        ...(c.hint ? { hint: c.hint } : {}),
        mastery: 'new',
      }));
      const createdDeck: FlashcardDeck = {
        id: `deck_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
        userId: user.uid || user.id || 'guest',
        title:
          deckTitleInput.trim() ||
          resp.deckTitle ||
          (sourceMode === 'chapter'
            ? `${resolvedChapterTitle} — AI Flashcards`
            : `${uploadedFileName || subjectLabel} — Study Flashcards`),
        sourceType: uploadedFileName && sourceMode === 'notes' ? 'file' : sourceMode,
        sourceLabel:
          sourceMode === 'notes'
            ? uploadedFileName || 'Uploaded Study Notes'
            : resolvedChapterTitle,
        subjectId,
        classLevel: activeClass,
        ...(sourceMode === 'chapter' ? { chapterTitle: resolvedChapterTitle } : {}),
        generatorMode: 'gemini',
        cards: mappedCards,
        createdAt: nowIso,
        createdAtMs: nowMs,
        updatedAt: nowIso,
        updatedAtMs: nowMs,
      };
      setActiveDeck(createdDeck);
    } catch (err: any) {
      const msg =
        err instanceof GeminiClientApiError
          ? err.message
          : err?.message || 'Gemini AI flashcard generation failed.';
      setErrorBanner(
        `${msg} You can retry with Gemini or click "Generate Offline Flashcards" below.`
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateOffline = () => {
    setErrorBanner(null);
    setSavedNotice(null);

    if (sourceMode === 'notes' && notesText.trim().length < 20) {
      setErrorBanner('Please paste study notes or upload a file (at least 20 characters) for offline flashcards.');
      return;
    }

    const result = generateOfflineFlashcardsFromSource({
      sourceType: uploadedFileName && sourceMode === 'notes' ? 'file' : sourceMode,
      subjectLabel,
      chapterTitle: sourceMode === 'chapter' ? resolvedChapterTitle : uploadedFileName || undefined,
      notesText: sourceMode === 'notes' ? notesText.trim() : undefined,
      topics: sourceMode === 'chapter' ? selectedChapterObj?.topics : undefined,
      formulaSheet: sourceMode === 'chapter' ? selectedChapterObj?.formulaSheet : undefined,
      cardCount,
    });

    if (result.cards.length === 0) {
      setErrorBanner('Could not extract flashcard pairs from this source. Add more structured lines (Term: Definition) or pick a syllabus chapter.');
      return;
    }

    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    setActiveDeck({
      id: `deck_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
      userId: user.uid || user.id || 'guest',
      title: deckTitleInput.trim() || result.deckTitle,
      sourceType: uploadedFileName && sourceMode === 'notes' ? 'file' : sourceMode,
      sourceLabel:
        sourceMode === 'notes'
          ? uploadedFileName || 'Uploaded Study Notes'
          : resolvedChapterTitle,
      subjectId,
      classLevel: activeClass,
      ...(sourceMode === 'chapter' ? { chapterTitle: resolvedChapterTitle } : {}),
      generatorMode: 'offline',
      cards: result.cards,
      createdAt: nowIso,
      createdAtMs: nowMs,
      updatedAt: nowIso,
      updatedAtMs: nowMs,
    });
  };

  const handleSaveToLibrary = async (deckToSave: FlashcardDeck) => {
    setIsSavingDeck(true);
    setSavedNotice(null);
    try {
      const saved = await saveFlashcardDeck({
        ...deckToSave,
        title: deckTitleInput.trim() || deckToSave.title,
      });
      setActiveDeck(saved);
      setSavedNotice(`Saved "${saved.title}" (${saved.cards.length} cards) to your Personal Study Library!`);
      void awardXp(
        'study_session_completed',
        `flashcard_deck_${saved.id}`,
        `Created flashcard deck: ${saved.title}`,
        { subjectId: saved.subjectId as SubjectId, classLevel: saved.classLevel }
      );
    } catch (err: any) {
      setErrorBanner(err?.message || 'Unable to save flashcard deck.');
    } finally {
      setIsSavingDeck(false);
    }
  };

  return (
    <div className="space-y-5" data-testid="flashcard-studio-panel">
      {/* Builder Card */}
      <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Layers className="w-4 h-4 text-violet-600" />
              <span>AI Digital Flashcard Generator</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Select a chapter or upload your study notes, generate interactive front/back flashcards, and save decks directly to your Personal Study Library.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveView('library')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-xs font-bold text-indigo-700 dark:text-indigo-300 cursor-pointer shrink-0"
          >
            <FolderHeart className="w-3.5 h-3.5" />
            <span>Saved Decks ({flashcardDecks.length})</span>
          </button>
        </div>

        {/* Source Switcher */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="flashcard-source-chapter-btn"
            onClick={() => setSourceMode('chapter')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
              sourceMode === 'chapter'
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Select Syllabus Chapter</span>
          </button>
          <button
            type="button"
            data-testid="flashcard-source-notes-btn"
            onClick={() => setSourceMode('notes')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
              sourceMode === 'notes'
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Upload / Paste Study Notes</span>
          </button>
        </div>

        {/* Common Metadata Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">Subject</label>
            <select
              value={subjectId}
              onChange={(e) => {
                const nextSub = e.target.value;
                setSubjectId(nextSub);
                const firstChap = CHAPTERS_DATA.find((c) => c.subjectId === nextSub);
                setSelectedChapterId(firstChap?.id || '');
              }}
              className="w-full text-xs font-semibold bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-xl p-2.5 border border-slate-200 dark:border-slate-700 outline-none"
            >
              {SUBJECTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">Cards in Deck</label>
            <select
              data-testid="flashcard-count-select"
              value={cardCount}
              onChange={(e) => setCardCount(Number(e.target.value))}
              className="w-full text-xs font-semibold bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-xl p-2.5 border border-slate-200 dark:border-slate-700 outline-none"
            >
              {WORKSPACE_FLASHCARD_COUNTS.map((cnt) => (
                <option key={cnt} value={cnt}>
                  {cnt} Flashcards
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">Depth</label>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as any)}
              className="w-full text-xs font-semibold bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-xl p-2.5 border border-slate-200 dark:border-slate-700 outline-none"
            >
              <option value="Basic">Basic Definitions</option>
              <option value="Intermediate">ICSE Exam Focus</option>
              <option value="Advanced">JEE Main Application</option>
              <option value="JEE Advanced">JEE Advanced High-Yield</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">Deck Title (Optional)</label>
            <input
              type="text"
              value={deckTitleInput}
              onChange={(e) => setDeckTitleInput(e.target.value)}
              placeholder="Auto-named from topic"
              className="w-full text-xs font-semibold bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-xl p-2.5 border border-slate-200 dark:border-slate-700 outline-none"
            />
          </div>
        </div>

        {sourceMode === 'chapter' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Choose Chapter</label>
              <select
                data-testid="flashcard-chapter-select"
                value={selectedChapterId}
                onChange={(e) => setSelectedChapterId(e.target.value)}
                className="w-full text-xs font-semibold bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-xl p-2.5 border border-slate-200 dark:border-slate-700 outline-none"
              >
                {chapterOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} (Class {c.classLevel})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Or Custom Topic Focus
              </label>
              <input
                type="text"
                value={customChapterTitle}
                onChange={(e) => setCustomChapterTitle(e.target.value)}
                placeholder="e.g. Refraction through a Prism"
                className="w-full text-xs font-semibold bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-xl p-2.5 border border-slate-200 dark:border-slate-700 outline-none"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-xs font-bold text-indigo-700 dark:text-indigo-300 cursor-pointer hover:bg-indigo-100">
                {extractingFile ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>
                  {extractingFile
                    ? 'Extracting Notes...'
                    : uploadedFileName
                      ? `Loaded: ${uploadedFileName}`
                      : 'Upload Notes (.txt, .md, .csv, .pdf)'}
                </span>
                <input
                  type="file"
                  data-testid="flashcard-notes-file-input"
                  accept=".txt,.md,.csv,.pdf"
                  onChange={handleNotesFileUpload}
                  className="hidden"
                />
              </label>
              <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                {notesText.length} / 12,000 chars
              </span>
            </div>

            <textarea
              rows={5}
              data-testid="flashcard-notes-textarea"
              value={notesText}
              onChange={(e) => setNotesText(e.target.value)}
              placeholder="Paste your revision notes, definitions (Term: Definition), formulas, or upload a study PDF/TXT file above..."
              className="w-full text-xs font-medium bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-slate-100 placeholder-slate-400 rounded-xl p-3 border border-slate-200 dark:border-slate-700 outline-none focus:border-indigo-500"
            />
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            data-testid="flashcard-generate-offline-btn"
            disabled={isGenerating}
            onClick={handleGenerateOffline}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
            <span>Generate Offline Flashcards</span>
          </button>

          <button
            type="button"
            data-testid="flashcard-generate-ai-btn"
            disabled={isGenerating}
            onClick={handleGenerateAi}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:opacity-95 disabled:opacity-60 text-white text-xs font-bold shadow-md shadow-indigo-600/20 cursor-pointer"
          >
            {isGenerating ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>{isGenerating ? 'Generating with Gemini...' : 'Generate AI Flashcards (Gemini)'}</span>
          </button>
        </div>
      </div>

      {errorBanner && (
        <div
          data-testid="flashcard-error-banner"
          className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p className="font-medium">{errorBanner}</p>
          </div>
          <button
            type="button"
            onClick={handleGenerateOffline}
            className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer shrink-0"
          >
            Use Offline Generator Instead
          </button>
        </div>
      )}

      {activeDeck && (
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md">
          <FlashcardDeckPlayer
            deck={activeDeck}
            onUpdateDeck={(updated) => setActiveDeck(updated)}
            onSaveDeck={handleSaveToLibrary}
            saving={isSavingDeck}
            savedNotice={savedNotice}
            onOpenLibrary={() => setActiveView('library')}
          />
        </div>
      )}
    </div>
  );
};
