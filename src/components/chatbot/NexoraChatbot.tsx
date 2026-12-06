import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Send,
  Sparkles,
  Paperclip,
  FileText,
  RotateCcw,
  Copy,
  Check,
  Plus,
  Trash2,
  AlertCircle,
  Languages,
  ArrowRight,
  X,
  History,
  ArrowLeft,
  Eraser,
  PanelLeft,
  Shapes,
  Download,
  MessageSquare,
  Square,
  Wand2,
  RefreshCw,
  Volume2,
  VolumeX,
  Pause,
  Play,
  FileDown,
  ChevronDown,
  Image as ImageIcon,
  Mic,
  MicOff,
  BookOpen,
  Upload,
  Bookmark,
  CheckCircle2,
  XCircle,
  Cpu,
  Camera,
  FolderOpen,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { MathRenderer } from '../common/MathRenderer';
import {
  AiDiagramResult,
  ChatMessage,
  NexoraModuleId,
  Question,
  SubjectId,
} from '../../types';
import { CHAPTERS_DATA, SUBJECTS } from '../../data/mockData';
import {
  formatAcademicLevelLabel,
  normalizeAcademicLevel,
} from '../../utils/chatPromptBuilder';
import {
  getVisualDimensions,
  VISUAL_STYLE_OPTIONS,
  type AiAspectRatio,
  type AiResolutionPreset,
  type AiVisualStyleMode,
} from '../../utils/aiRouter';
import {
  CHAT_THEME_CHANGE_EVENT,
  ChatThemeId,
  getChatThemeById,
  loadSavedChatTheme,
  saveChatTheme,
} from '../../utils/chatThemeUtils';
import { ChatThemePicker } from '../chat/ChatThemePicker';
import {
  isWebSpeechTtsSupported,
  prepareSpeechText,
  resolveSpeechLangTag,
  selectPreferredSpeechVoice,
  SPEECH_RATE_OPTIONS,
  splitSpeechChunks,
  type SpeechPlaybackState,
} from '../../utils/speechUtils';
import {
  buildConversationMarkdownExport,
  buildExportFileName,
  buildMultiPageStudyPdfBlob,
  conversationToPdfSections,
  parseMarkdownIntoPdfSections,
} from '../../utils/chatExportUtils';
import {
  detectBrowserLocalAi,
  NEXORA_MODULES,
  runNexoraIntelligenceEngine,
} from '../../utils/nexoraIntelligenceEngine';
import { generateBiologySvgDiagram } from '../../utils/biologyTutorEngine';
import {
  BookIngestProgress,
  ingestDocumentFileInChunks,
} from '../../utils/bookIntelligence';
import { saveIndexedBook } from '../../utils/indexedDbKnowledge';
import {
  deleteTutorConversationFromFirestore,
  fetchTutorConversationsFromFirestore,
  saveTutorConversationToFirestore,
} from '../../services/learningMemoryService';
import {
  askGeminiTutor,
  fetchGeminiAiStatus,
  GeminiClientApiError,
  streamGeminiTutor,
} from '../../services/geminiAiService';
import {
  getExamOptionsForClass,
  normalizeExamPrepForClass,
  normalizeTutorAnswerMode,
  normalizeTutorClassLevel,
  TUTOR_ANSWER_MODES,
  TUTOR_BOARDS,
  TUTOR_CLASSES,
  TUTOR_SUBJECTS,
} from '../../utils/geminiAiHelpers';
import {
  buildGeminiTutorAttachmentsPayload,
  extractBase64FromDataUrl,
  formatTutorAttachmentSize,
  MAX_TUTOR_ATTACHMENTS,
  TutorComposerAttachment,
  validateTutorAttachmentFile,
} from '../../utils/tutorAttachmentUtils';
import type {
  GeminiAiStatusResponse,
  GeminiTutorAnswerMode,
  GeminiTutorAttachment,
  GeminiTutorBoard,
} from '../../types';

interface Conversation {
  id: string;
  title: string;
  timestamp: string;
  moduleId?: NexoraModuleId;
  messages: ChatMessage[];
}

const UNCLEAR_IMAGE_OCR_MESSAGE =
  'The uploaded image is unclear or has insufficient contrast/text to read reliably. Please try a sharper, high-contrast image.';

function getStarterPromptsForModuleAndLevel(moduleId: NexoraModuleId, level: string): string[] {
  if (moduleId === 'jee_tutor') {
    return [
      'Calculate force for mass 5 kg and acceleration 4 m/s^2',
      'Solve x^2 - 5x + 6 = 0',
      'Balance Fe + O2 -> Fe2O3',
    ];
  }
  if (moduleId === 'question_solver') {
    return [
      'Solve 2x^2 - 5x + 2 = 0',
      'Find molecular mass of H2SO4',
      'Calculate velocity if u = 4 m/s, a = 3 m/s^2, t = 5 s',
    ];
  }
  if (moduleId === 'revision_assistant') {
    return [
      'Summarize Newton’s Laws of Motion and formulas',
      'Revision summary of Refraction and Snell’s Law',
      'Show labelled diagram of Plant Cell and organelles',
    ];
  }
  if (moduleId === 'practice_generator') {
    return [
      'Generate 5 practice questions on Physics Force & Pressure',
      'Generate 5 Chemistry questions for Class 9 ICSE',
      'Create 4 Mathematics practice MCQs',
    ];
  }
  if (moduleId === 'book_intelligence') {
    return [
      'Search my uploaded textbooks for definitions and formulas',
      'Summarize key points from my indexed study PDF',
    ];
  }
  if (moduleId === 'doubt_solver') {
    return [
      'Why does a sharp knife cut better than a blunt one?',
      'Difference between Speed and Velocity',
    ];
  }

  switch (normalizeAcademicLevel(level)) {
    case '8':
      return [
        'Solve 3x - 6 = 9',
        'Explain Plant Cell structure with labelled diagram',
        'Balance H2 + O2 -> H2O',
      ];
    case '9':
      return [
        'Explain Newton’s Second Law of Motion',
        'Solve x^2 - 7x + 12 = 0',
        'Explain Mitochondria structure with diagram',
      ];
    case '10':
      return [
        'Explain Refraction and Snell’s Law',
        'Solve 2x^2 - 5x + 2 = 0',
        'Find molar mass of H2SO4',
      ];
    default:
      return [
        'Solve x^2 - 5x + 6 = 0',
        'Balance Fe + O2 -> Fe2O3',
        'Calculate force for m = 10 kg and a = 2.5 m/s^2',
      ];
  }
}

function formatBytesShort(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function runClientImageOcr(dataUrl: string): Promise<{ text: string; confidence: number }> {
  const mod = await import('tesseract.js');
  const createWorker = mod.createWorker || (mod as any).default?.createWorker;
  if (typeof createWorker === 'function') {
    const worker = await createWorker('eng');
    try {
      const result = await worker.recognize(dataUrl);
      const text = (result?.data?.text || '').trim();
      const confidence = Number(result?.data?.confidence ?? 0);
      return { text, confidence };
    } finally {
      await worker.terminate();
    }
  }
  const recognize = (mod as any).recognize || (mod as any).default?.recognize;
  if (typeof recognize === 'function') {
    const result = await recognize(dataUrl, 'eng');
    return {
      text: (result?.data?.text || '').trim(),
      confidence: Number(result?.data?.confidence ?? 0),
    };
  }
  return { text: '', confidence: 0 };
}

interface NexoraChatbotProps {
  onExit?: () => void;
}

export const NexoraChatbot: React.FC<NexoraChatbotProps> = ({ onExit }) => {
  const {
    user,
    firebaseUser,
    activeClass,
    selectedSubjectId,
    setActiveView,
    pendingTutorContext,
    setPendingTutorContext,
    indexedBooks,
    indexedBookChunks,
    refreshKnowledgeIndex,
    deleteUserIndexedBook,
    bankQuestions,
    learningMemory,
    recordTopicVisit,
    toggleBookmarkQuestion,
    recordBookAccess,
    recordPracticeHistory,
  } = useApp();

  const [activeModule, setActiveModule] = useState<NexoraModuleId>('ai_tutor');
  const [tutorMode, setTutorMode] = useState<'chat' | 'diagram'>('chat');
  const [showBookDrawer, setShowBookDrawer] = useState(false);
  const [chatLevel, setChatLevel] = useState<string>(() => normalizeTutorClassLevel(activeClass));
  const [examPrep, setExamPrep] = useState<string>(() =>
    normalizeExamPrepForClass(normalizeTutorClassLevel(activeClass), user?.targetExam)
  );
  const [answerMode, setAnswerMode] = useState<GeminiTutorAnswerMode>('deep');
  const [chatSubject, setChatSubject] = useState<string>(() => selectedSubjectId || 'all');
  const [chatChapter, setChatChapter] = useState<string>('');
  const [contextBanner, setContextBanner] = useState<string | null>(null);
  const [pendingContextMeta, setPendingContextMeta] = useState<{
    options?: string[];
    selectedAnswer?: string;
    correctAnswer?: string;
  } | null>(null);
  const [tutorBoard, setTutorBoard] = useState<GeminiTutorBoard>('ICSE');
  const [geminiStatus, setGeminiStatus] = useState<GeminiAiStatusResponse | null>(null);
  const [attachments, setAttachments] = useState<TutorComposerAttachment[]>([]);
  const [showAttachMenu, setShowAttachMenu] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    fetchGeminiAiStatus()
      .then((st) => {
        if (!cancelled && isMountedRef.current) setGeminiStatus(st);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const normalized = normalizeTutorClassLevel(activeClass);
    setChatLevel(normalized);
    setExamPrep((prev) => normalizeExamPrepForClass(normalized, prev));
  }, [activeClass]);

  useEffect(() => {
    if (selectedSubjectId) {
      setChatSubject(selectedSubjectId);
    }
  }, [selectedSubjectId]);

  const [conversations, setConversations] = useState<Conversation[]>(() => {
    const saved = localStorage.getItem('nexora_conversations');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch {}
    }
    const initLevel = normalizeAcademicLevel(activeClass);
    const levelLabel = formatAcademicLevelLabel(initLevel);
    return [
      {
        id: 'conv-1',
        title: `${levelLabel} Intelligence Session`,
        timestamp: 'Today',
        moduleId: 'ai_tutor',
        messages: [
          {
            id: 'm-1',
            sender: 'assistant',
            moduleId: 'ai_tutor',
            engineBadge: 'NEXORA AI Tutor',
            content: `Hello **${user.name}**! Welcome to **NEXORA AI Tutor**.\n\nChoose your **Answer Mode** (**Fast** or **Deep**), **Class (6–12)**, **Exam Preparation**, **Board**, and **Subject** above. Ask any Mathematics, Physics, Chemistry, Biology, or school question — or attach an image or PDF anytime!`,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            suggestedFollowUps: getStarterPromptsForModuleAndLevel('ai_tutor', initLevel),
          },
        ],
      },
    ];
  });

  const [currentConvId, setCurrentConvId] = useState<string>(conversations[0]?.id || 'conv-1');
  const [inputText, setInputText] = useState('');
  const [language, setLanguage] = useState<'en' | 'hi'>('en');
  const [isLoading, setIsLoading] = useState(false);
  const [statusLabel, setStatusLabel] = useState('Thinking...');
  const [apiError, setApiError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showMobileHistory, setShowMobileHistory] = useState(false);
  const [showDesktopHistory, setShowDesktopHistory] = useState(true);
  const [practiceSelections, setPracticeSelections] = useState<Record<string, number>>({});
  const [practiceChecked, setPracticeChecked] = useState<Record<string, boolean>>({});

  // Book Intelligence upload state
  const [bookTitleInput, setBookTitleInput] = useState('');
  const [bookIngestProgress, setBookIngestProgress] = useState<BookIngestProgress | null>(null);
  const [bookUploadError, setBookUploadError] = useState<string | null>(null);
  const [bookUploadSuccess, setBookUploadSuccess] = useState<string | null>(null);

  const [chatThemeId, setChatThemeId] = useState<ChatThemeId>(() =>
    loadSavedChatTheme(user?.equippedRewards?.chatThemeKey)
  );
  const ttsSupported = isWebSpeechTtsSupported();
  const voiceInputSupported =
    typeof window !== 'undefined' &&
    Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [speechState, setSpeechState] = useState<SpeechPlaybackState>('idle');
  const [speechRate, setSpeechRate] = useState<number>(1);
  const [autoReadEnabled, setAutoReadEnabled] = useState<boolean>(false);
  const [ttsNotice, setTtsNotice] = useState<string | null>(null);
  const [showExportMenu, setShowExportMenu] = useState<boolean>(false);
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);

  // Local Visual Diagram & Study Guide Studio state
  const [diagramPrompt, setDiagramPrompt] = useState('');
  const [visualStyleMode, setVisualStyleMode] = useState<AiVisualStyleMode>('diagram');
  const [visualAspectRatio] = useState<AiAspectRatio>('16:9');
  const [visualResolution] = useState<AiResolutionPreset>('1K');
  const [diagramError, setDiagramError] = useState<string | null>(null);
  const [diagramResult, setDiagramResult] = useState<AiDiagramResult | null>(null);
  const [generatedGallery, setGeneratedGallery] = useState<AiDiagramResult[]>([]);
  const [topicPdfError, setTopicPdfError] = useState<string | null>(null);
  const [topicPdfResult, setTopicPdfResult] = useState<{
    id: string;
    topic: string;
    markdown: string;
    model: string;
    timestamp: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const bookFileInputRef = useRef<HTMLInputElement>(null);
  const chatInputRef = useRef<HTMLTextAreaElement>(null);
  const attachMenuRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const isMountedRef = useRef(true);
  const inFlightSubmitRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const speechRunIdRef = useRef(0);
  const speakingContentRef = useRef<{ id: string; content: string } | null>(null);
  const lastAutoReadMsgIdRef = useRef<string | null>(null);
  const speechRecognitionRef = useRef<any>(null);
  const handledContextIdRef = useRef<string | null>(null);

  const currentConv = conversations.find((c) => c.id === currentConvId) || conversations[0];
  const chatTheme = getChatThemeById(chatThemeId);
  const { tokens } = chatTheme;
  const activeModuleMeta =
    NEXORA_MODULES.find((m) => m.id === activeModule) || NEXORA_MODULES[0];
  const examOptions = useMemo(() => getExamOptionsForClass(chatLevel), [chatLevel]);
  const connectionStateLabel = useMemo(() => {
    const svc = geminiStatus?.services?.tutor;
    if (!svc) return 'Ready';
    if (svc.status === 'ready') return 'Cloud AI Connected';
    if (svc.status === 'disabled') return 'Paused by Admin';
    if (svc.status === 'unconfigured') return 'Offline Mode Ready';
    return svc.connectionLabel || 'Cloud + Offline Ready';
  }, [geminiStatus]);
  const hasProcessingAttachment = attachments.some((a) => a.status === 'processing');

  // Hydrate cloud tutor conversations on sign-in
  useEffect(() => {
    if (!firebaseUser?.uid) return;
    let cancelled = false;
    fetchTutorConversationsFromFirestore(firebaseUser.uid)
      .then((remote) => {
        if (cancelled || !remote.length) return;
        setConversations((prev) => {
          const map = new Map<string, Conversation>();
          for (const c of prev) map.set(c.id, c);
          for (const rc of remote) {
            if (!map.has(rc.id)) {
              map.set(rc.id, {
                id: rc.id,
                title: rc.title,
                timestamp: rc.updatedAtMs ? new Date(rc.updatedAtMs).toLocaleDateString() : 'Saved',
                moduleId: rc.moduleId,
                messages: (rc.messages || []).map((m) => ({
                  id: m.id,
                  sender: m.sender === 'user' ? 'user' : 'assistant',
                  content: m.text,
                  moduleId: m.moduleId,
                  engineBadge: m.sourceBadge,
                  timestamp: new Date(m.timestampMs).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  }),
                })),
              });
            }
          }
          return Array.from(map.values()).slice(0, 25);
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [firebaseUser?.uid]);

  const stopSpeech = () => {
    speechRunIdRef.current += 1;
    speakingContentRef.current = null;
    if (isWebSpeechTtsSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    if (isMountedRef.current) {
      setSpeakingMessageId(null);
      setSpeechState('idle');
    }
  };

  const stopVoiceInput = () => {
    const rec = speechRecognitionRef.current;
    speechRecognitionRef.current = null;
    if (rec) {
      try {
        rec.stop();
      } catch {}
    }
    if (isMountedRef.current) {
      setIsListening(false);
    }
  };

  const handleToggleVoiceInput = () => {
    if (!voiceInputSupported) {
      setTtsNotice('Browser microphone dictation is not supported in this browser.');
      return;
    }
    if (isListening) {
      stopVoiceInput();
      return;
    }
    try {
      const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      const rec = new SR();
      rec.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event: any) => {
        const transcript = event?.results?.[0]?.[0]?.transcript || '';
        if (transcript && isMountedRef.current) {
          setInputText((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };
      rec.onerror = () => {
        if (isMountedRef.current) {
          setIsListening(false);
          setTtsNotice('Could not capture voice input. Please type your question.');
        }
      };
      rec.onend = () => {
        if (isMountedRef.current) setIsListening(false);
      };
      speechRecognitionRef.current = rec;
      setIsListening(true);
      rec.start();
    } catch {
      setIsListening(false);
      setTtsNotice('Microphone permission was denied or unavailable.');
    }
  };

  const speakChunksSequentially = (
    msgId: string,
    rawContent: string,
    rateOverride?: number
  ) => {
    if (!isWebSpeechTtsSupported()) {
      setTtsNotice('Text-to-speech is not supported in this browser.');
      return;
    }

    const spokenText = prepareSpeechText(rawContent);
    const chunks = splitSpeechChunks(spokenText, 220);
    if (chunks.length === 0) {
      stopSpeech();
      return;
    }

    const runId = ++speechRunIdRef.current;
    const rateToUse = rateOverride ?? speechRate;
    speakingContentRef.current = { id: msgId, content: rawContent };
    setTtsNotice(null);
    setSpeakingMessageId(msgId);
    setSpeechState('speaking');

    try {
      window.speechSynthesis.cancel();
    } catch {}

    const langTag = resolveSpeechLangTag(language, spokenText);
    const availableVoices = window.speechSynthesis.getVoices?.() || [];
    const chosenVoice = selectPreferredSpeechVoice(availableVoices, langTag);

    const speakChunkAt = (chunkIdx: number) => {
      if (!isMountedRef.current || speechRunIdRef.current !== runId) return;
      if (chunkIdx >= chunks.length) {
        speakingContentRef.current = null;
        setSpeakingMessageId(null);
        setSpeechState('idle');
        return;
      }

      const utter = new SpeechSynthesisUtterance(chunks[chunkIdx]);
      utter.lang = langTag;
      utter.rate = rateToUse;
      if (chosenVoice) {
        try {
          utter.voice = chosenVoice;
        } catch {}
      }

      utter.onend = () => {
        if (!isMountedRef.current || speechRunIdRef.current !== runId) return;
        speakChunkAt(chunkIdx + 1);
      };

      utter.onerror = (event: SpeechSynthesisErrorEvent) => {
        if (!isMountedRef.current || speechRunIdRef.current !== runId) return;
        if (event?.error === 'canceled' || event?.error === 'interrupted') return;
        speakingContentRef.current = null;
        setSpeakingMessageId(null);
        setSpeechState('idle');
        setTtsNotice('Voice playback is unavailable on this device.');
      };

      try {
        window.speechSynthesis.speak(utter);
      } catch {
        speakingContentRef.current = null;
        setSpeakingMessageId(null);
        setSpeechState('idle');
        setTtsNotice('Unable to start browser speech playback.');
      }
    };

    speakChunkAt(0);
  };

  const handleToggleMessageSpeech = (msgId: string, content: string) => {
    if (!isWebSpeechTtsSupported()) {
      setTtsNotice('Text-to-speech is not supported in this browser.');
      return;
    }

    if (speakingMessageId === msgId) {
      if (speechState === 'speaking') {
        try {
          window.speechSynthesis.pause();
          setSpeechState('paused');
        } catch {
          stopSpeech();
        }
      } else if (speechState === 'paused') {
        try {
          window.speechSynthesis.resume();
          setSpeechState('speaking');
        } catch {
          speakChunksSequentially(msgId, content);
        }
      }
      return;
    }

    speakChunksSequentially(msgId, content);
  };

  const handleCycleSpeechRate = () => {
    const curIdx = SPEECH_RATE_OPTIONS.indexOf(
      speechRate as (typeof SPEECH_RATE_OPTIONS)[number]
    );
    const nextRate = SPEECH_RATE_OPTIONS[(curIdx + 1) % SPEECH_RATE_OPTIONS.length];
    setSpeechRate(nextRate);
    if (speakingContentRef.current && speechState !== 'idle') {
      speakChunksSequentially(
        speakingContentRef.current.id,
        speakingContentRef.current.content,
        nextRate
      );
    }
  };

  const handleThemeChange = (nextThemeId: ChatThemeId) => {
    const persisted = saveChatTheme(nextThemeId);
    setChatThemeId(persisted);
  };

  useEffect(() => {
    const handleSyncTheme = (e: Event) => {
      const detail = (e as CustomEvent<{ themeId?: ChatThemeId }>).detail;
      if (detail?.themeId) setChatThemeId(detail.themeId);
      else setChatThemeId(loadSavedChatTheme(user?.equippedRewards?.chatThemeKey));
    };
    window.addEventListener(CHAT_THEME_CHANGE_EVENT, handleSyncTheme);
    return () => window.removeEventListener(CHAT_THEME_CHANGE_EVENT, handleSyncTheme);
  }, [user?.equippedRewards?.chatThemeKey]);

  useEffect(() => {
    if (!showExportMenu && !showAttachMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (showExportMenu && exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setShowExportMenu(false);
      }
      if (showAttachMenu && attachMenuRef.current && !attachMenuRef.current.contains(e.target as Node)) {
        setShowAttachMenu(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowExportMenu(false);
        setShowAttachMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [showExportMenu, showAttachMenu]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      abortControllerRef.current?.abort();
      speechRunIdRef.current += 1;
      try {
        speechRecognitionRef.current?.abort?.();
      } catch {}
      speechRecognitionRef.current = null;
      if (isWebSpeechTtsSupported()) {
        try {
          window.speechSynthesis.cancel();
        } catch {}
      }
    };
  }, []);

  useEffect(() => {
    if (!autoReadEnabled || isLoading || !currentConv?.messages?.length) return;
    const lastMsg = currentConv.messages[currentConv.messages.length - 1];
    if (
      lastMsg &&
      lastMsg.sender === 'assistant' &&
      !lastMsg.isError &&
      lastMsg.id.startsWith('bot-') &&
      lastAutoReadMsgIdRef.current !== lastMsg.id
    ) {
      lastAutoReadMsgIdRef.current = lastMsg.id;
      speakChunksSequentially(lastMsg.id, lastMsg.content);
    }
  }, [autoReadEnabled, isLoading, currentConv?.messages]);

  useEffect(() => {
    try {
      localStorage.setItem('nexora_conversations', JSON.stringify(conversations.slice(0, 20)));
    } catch {}
  }, [conversations]);

  useEffect(() => {
    const el = messagesContainerRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
  }, [currentConv?.messages, isLoading]);

  // Auto-resize composer textarea cleanly
  useEffect(() => {
    const ta = chatInputRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    const nextH = Math.min(140, Math.max(40, ta.scrollHeight));
    ta.style.height = `${nextH}px`;
  }, [inputText]);

  const handleStopGenerating = () => {
    abortControllerRef.current?.abort();
  };

  // Core unified sendMessage function with multi-attachment support, AbortController, and honest fallback
  const sendMessage = async (
    textToSend?: string,
    overrideOpts?: {
      moduleId?: NexoraModuleId;
      subjectId?: string;
      chapterTitle?: string;
      classLevel?: string;
      options?: string[];
      selectedAnswer?: string;
      correctAnswer?: string;
      skipFileClear?: boolean;
      forceLocal?: boolean;
      replaceAssistantMessageId?: string;
      skipAppendUserMessage?: boolean;
      attachmentsOverride?: GeminiTutorAttachment[];
    }
  ) => {
    if (inFlightSubmitRef.current) return;

    stopSpeech();
    stopVoiceInput();
    setApiError(null);
    setShowAttachMenu(false);

    const rawText = (textToSend ?? inputText).trim();
    const activeAttachments = overrideOpts?.skipFileClear
      ? []
      : attachments.filter((a) => a.status !== 'error');

    if (activeAttachments.some((a) => a.status === 'processing')) {
      setApiError('Please wait a moment while your attached files finish processing.');
      return;
    }

    if (!rawText && activeAttachments.length === 0 && !overrideOpts?.attachmentsOverride?.length) {
      return;
    }

    inFlightSubmitRef.current = true;
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const moduleToUse = overrideOpts?.moduleId || activeModule;
    const subjectToUse = overrideOpts?.subjectId || chatSubject;
    const chapterToUse = overrideOpts?.chapterTitle ?? chatChapter;
    const levelToUse = normalizeTutorClassLevel(overrideOpts?.classLevel || chatLevel);
    const examToUse = normalizeExamPrepForClass(levelToUse, examPrep);
    const modeToUse = normalizeTutorAnswerMode(answerMode);
    const tryGeminiCloud =
      !overrideOpts?.forceLocal &&
      geminiStatus?.services?.tutor?.status !== 'disabled' &&
      geminiStatus?.services?.tutor?.status !== 'unconfigured';

    setTutorMode('chat');
    setIsLoading(true);
    setStatusLabel(
      modeToUse === 'fast'
        ? 'Generating fast answer...'
        : 'Preparing deep step-by-step explanation...'
    );

    const firstImg = activeAttachments.find((a) => a.kind === 'image');
    const firstDoc = activeAttachments.find((a) => a.kind !== 'image');

    const userDisplayText =
      rawText ||
      (firstImg && activeAttachments.length > 1
        ? `Analyze ${activeAttachments.length} attached files (${activeAttachments.map((a) => a.name).join(', ')})`
        : firstImg
          ? `Analyze uploaded image: ${firstImg.name}`
          : firstDoc
            ? `Analyze attached document: ${firstDoc.name}`
            : 'Ask about attached study files');

    const attachedImageUrls = activeAttachments
      .filter((a) => a.kind === 'image' && a.dataUrl)
      .map((a) => a.dataUrl as string);
    const attachedDocNames = activeAttachments
      .filter((a) => a.kind !== 'image')
      .map((a) => a.name);

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      content: userDisplayText,
      imageUrl: attachedImageUrls[0],
      attachedImages: attachedImageUrls.length > 0 ? attachedImageUrls : undefined,
      attachedFileNames: attachedDocNames.length > 0 ? attachedDocNames : undefined,
      moduleId: moduleToUse,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const targetConvId = currentConv.id;
    const priorHistory = currentConv.messages
      .filter(
        (m) =>
          !m.isError &&
          m.content.trim().length > 0 &&
          m.id !== overrideOpts?.replaceAssistantMessageId
      )
      .slice(-8)
      .map((m) => ({
        role: (m.sender === 'user' ? 'user' : 'model') as 'user' | 'model',
        text: m.content.slice(0, 2000),
      }));

    if (!overrideOpts?.forceLocal && !overrideOpts?.skipAppendUserMessage) {
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== targetConvId) return c;
          const shouldRetitle = c.messages.length <= 1;
          return {
            ...c,
            moduleId: moduleToUse,
            title: shouldRetitle ? userDisplayText.slice(0, 42) : c.title,
            timestamp: 'Just now',
            messages: [...c.messages, userMsg],
          };
        })
      );
    }

    if (!textToSend) {
      setInputText('');
    }
    if (activeAttachments.length > 0 && !overrideOpts?.skipFileClear) {
      setAttachments([]);
    }

    const commitAssistantMessage = (assistantMsg: ChatMessage, syncCloud = true) => {
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== targetConvId) return c;
          const nextMessages = overrideOpts?.replaceAssistantMessageId
            ? c.messages.map((m) =>
                m.id === overrideOpts.replaceAssistantMessageId ? assistantMsg : m
              )
            : [...c.messages, assistantMsg];

          const updatedConv: Conversation = {
            ...c,
            moduleId: assistantMsg.moduleId || moduleToUse,
            timestamp: 'Just now',
            messages: nextMessages,
          };
          if (syncCloud && firebaseUser?.uid && !assistantMsg.isError) {
            void saveTutorConversationToFirestore(firebaseUser.uid, {
              id: updatedConv.id,
              title: updatedConv.title,
              moduleId: updatedConv.moduleId || moduleToUse,
              subjectId: subjectToUse !== 'all' ? subjectToUse : undefined,
              classLevel: levelToUse,
              chapterTitle: chapterToUse || undefined,
              messages: updatedConv.messages.map((m) => ({
                id: m.id,
                sender: m.sender === 'user' ? 'user' : 'ai',
                text: m.content,
                moduleId: m.moduleId,
                sourceBadge: m.engineBadge,
                timestampMs: Date.now(),
              })),
              updatedAtMs: Date.now(),
            }).catch(() => {});
          }
          return updatedConv;
        })
      );
    };

    try {
      let cloudError: GeminiClientApiError | Error | null = null;

      if (tryGeminiCloud) {
        const attachmentPayloads =
          overrideOpts?.attachmentsOverride && overrideOpts.attachmentsOverride.length > 0
            ? overrideOpts.attachmentsOverride
            : buildGeminiTutorAttachmentsPayload(activeAttachments);

        const activeBotMsgId =
          overrideOpts?.replaceAssistantMessageId || `bot-${Date.now()}`;
        const engineBadgeText = `Class ${levelToUse} • ${tutorBoard} • ${examToUse} • ${modeToUse === 'fast' ? 'Fast Answer' : 'Deep Answer'}`;
        const followUpsList = getStarterPromptsForModuleAndLevel(moduleToUse, levelToUse).slice(0, 3);
        let botMessageInserted = false;
        let latestStreamText = '';

        const upsertStreamingBotMessage = (contentText: string) => {
          botMessageInserted = true;
          latestStreamText = contentText;
          const partialMsg: ChatMessage = {
            id: activeBotMsgId,
            sender: 'assistant',
            content: contentText,
            moduleId: moduleToUse,
            engineBadge: engineBadgeText,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          };
          setConversations((prev) =>
            prev.map((c) => {
              if (c.id !== targetConvId) return c;
              const alreadyExists = c.messages.some((m) => m.id === activeBotMsgId);
              const nextMessages = alreadyExists
                ? c.messages.map((m) => (m.id === activeBotMsgId ? { ...m, ...partialMsg } : m))
                : [...c.messages, partialMsg];
              return {
                ...c,
                moduleId: moduleToUse,
                timestamp: 'Just now',
                messages: nextMessages,
              };
            })
          );
        };

        const finalizeStreamedMessage = (finalContent: string) => {
          const finalMsg: ChatMessage = {
            id: activeBotMsgId,
            sender: 'assistant',
            content: finalContent,
            moduleId: moduleToUse,
            engineBadge: engineBadgeText,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            suggestedFollowUps: followUpsList,
          };
          setConversations((prev) =>
            prev.map((c) => {
              if (c.id !== targetConvId) return c;
              const alreadyExists = c.messages.some((m) => m.id === activeBotMsgId);
              const nextMessages = alreadyExists
                ? c.messages.map((m) => (m.id === activeBotMsgId ? finalMsg : m))
                : [...c.messages, finalMsg];
              const updatedConv: Conversation = {
                ...c,
                moduleId: moduleToUse,
                timestamp: 'Just now',
                messages: nextMessages,
              };
              if (firebaseUser?.uid) {
                void saveTutorConversationToFirestore(firebaseUser.uid, {
                  id: updatedConv.id,
                  title: updatedConv.title,
                  moduleId: updatedConv.moduleId || moduleToUse,
                  subjectId: subjectToUse !== 'all' ? subjectToUse : undefined,
                  classLevel: levelToUse,
                  chapterTitle: chapterToUse || undefined,
                  messages: updatedConv.messages.map((m) => ({
                    id: m.id,
                    sender: m.sender === 'user' ? 'user' : 'ai',
                    text: m.content,
                    moduleId: m.moduleId,
                    sourceBadge: m.engineBadge,
                    timestampMs: Date.now(),
                  })),
                  updatedAtMs: Date.now(),
                }).catch(() => {});
              }
              return updatedConv;
            })
          );
        };

        const requestPayload = {
          prompt: userDisplayText,
          classLevel: levelToUse,
          board: tutorBoard,
          examPrep: examToUse,
          subjectId: subjectToUse !== 'all' ? subjectToUse : undefined,
          chapterTitle: chapterToUse || undefined,
          mode: 'tutor' as const,
          answerMode: modeToUse,
          language,
          history: priorHistory,
          attachment: attachmentPayloads[0],
          attachments: attachmentPayloads,
        };

        try {
          const geminiRes = await streamGeminiTutor(requestPayload, {
            signal: controller.signal,
            onMeta: () => {
              if (isMountedRef.current) {
                setStatusLabel(
                  modeToUse === 'fast'
                    ? 'Streaming fast answer...'
                    : 'Streaming detailed explanation...'
                );
              }
            },
            onChunk: (_delta, accumulated) => {
              if (isMountedRef.current) {
                upsertStreamingBotMessage(accumulated);
              }
            },
          });

          finalizeStreamedMessage(geminiRes.answer);

          if (subjectToUse && subjectToUse !== 'all') {
            recordTopicVisit(subjectToUse, chapterToUse || undefined);
          }
          setPendingContextMeta(null);
          void fetchGeminiAiStatus()
            .then((st) => {
              if (isMountedRef.current) setGeminiStatus(st);
            })
            .catch(() => {});
          return;
        } catch (err: any) {
          if (err instanceof GeminiClientApiError && err.errorCode === 'USER_ABORTED') {
            if (botMessageInserted && latestStreamText.trim()) {
              finalizeStreamedMessage(latestStreamText.trim());
            }
            setApiError('Response generation stopped.');
            return;
          }
          if (!botMessageInserted && err instanceof GeminiClientApiError && err.errorCode === 'CONNECTIVITY_ERROR') {
            try {
              const fallbackJson = await askGeminiTutor(requestPayload, { signal: controller.signal });
              finalizeStreamedMessage(fallbackJson.answer);
              if (subjectToUse && subjectToUse !== 'all') {
                recordTopicVisit(subjectToUse, chapterToUse || undefined);
              }
              setPendingContextMeta(null);
              return;
            } catch (retryErr: any) {
              if (retryErr instanceof GeminiClientApiError && retryErr.errorCode === 'USER_ABORTED') {
                setApiError('Response generation stopped.');
                return;
              }
              cloudError = retryErr instanceof Error ? retryErr : new Error(String(retryErr || 'Cloud AI failed'));
            }
          } else {
            cloudError = err instanceof Error ? err : new Error(String(err || 'Cloud AI failed'));
          }
          void fetchGeminiAiStatus()
            .then((st) => {
              if (isMountedRef.current) setGeminiStatus(st);
            })
            .catch(() => {});
        }
      }

      if (controller.signal.aborted) {
        return;
      }

      let ocrTextExtracted: string | undefined;
      let ocrNotice: string | undefined;

      if (firstImg?.dataUrl) {
        try {
          const ocrRes = await runClientImageOcr(firstImg.dataUrl);
          if (ocrRes.text.replace(/\s+/g, '').length < 3 || ocrRes.confidence < 25) {
            ocrNotice = UNCLEAR_IMAGE_OCR_MESSAGE;
          } else {
            ocrTextExtracted = ocrRes.text;
          }
        } catch {
          ocrNotice = UNCLEAR_IMAGE_OCR_MESSAGE;
        }
      }

      if (ocrNotice && !rawText) {
        commitAssistantMessage(
          {
            id: `bot-${Date.now()}`,
            sender: 'assistant',
            content: ocrNotice,
            moduleId: 'image_pro',
            engineBadge: 'Image Text Check',
            isError: true,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
          false
        );
        return;
      }

      const combinedPrompt = ocrTextExtracted
        ? `${rawText ? rawText + '\n\n' : ''}OCR Extracted Text:\n${ocrTextExtracted}`
        : userDisplayText;

      const engineRes = runNexoraIntelligenceEngine({
        prompt: combinedPrompt,
        moduleId: moduleToUse,
        subjectId: (subjectToUse as SubjectId | 'all') || 'all',
        chapterTitle: chapterToUse || undefined,
        classLevel: levelToUse,
        answerMode: modeToUse,
        books: indexedBooks,
        bookChunks: indexedBookChunks,
        extraQuestions: bankQuestions,
        ocrText: ocrTextExtracted,
        options: overrideOpts?.options ?? pendingContextMeta?.options,
        selectedAnswer: overrideOpts?.selectedAnswer ?? pendingContextMeta?.selectedAnswer,
        correctAnswer: overrideOpts?.correctAnswer ?? pendingContextMeta?.correctAnswer,
      });

      const honestCloudErrorText = cloudError
        ? cloudError.message
        : 'AI Tutor could not reach the cloud service right now. Please try again in a moment.';

      const responseContent = engineRes.foundReliableSource
        ? ocrNotice
          ? `${ocrNotice}\n\n${engineRes.answer}`
          : engineRes.answer
        : honestCloudErrorText;

      const assistantMsg: ChatMessage = {
        id: `bot-${Date.now()}`,
        sender: 'assistant',
        content: responseContent,
        moduleId: engineRes.moduleUsed,
        engineBadge: engineRes.foundReliableSource
          ? `Offline Solver • Class ${levelToUse} • ${modeToUse === 'fast' ? 'Fast Answer' : 'Deep Answer'}`
          : 'Tutor Notice',
        isError: !engineRes.foundReliableSource,
        svgDiagram: engineRes.svgDiagram,
        diagramTitle: engineRes.diagramTitle,
        citations: engineRes.citations,
        practiceQuestions: engineRes.practiceQuestions,
        suggestedFollowUps: engineRes.followUpSuggestions,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      commitAssistantMessage(assistantMsg, engineRes.foundReliableSource);

      if (subjectToUse && subjectToUse !== 'all') {
        recordTopicVisit(subjectToUse, chapterToUse || undefined);
      }
      if (engineRes.citations?.length) {
        const firstBookCit = engineRes.citations.find((c) => c.bookTitle);
        if (firstBookCit?.bookTitle) {
          const matchedBook = indexedBooks.find((b) => b.title === firstBookCit.bookTitle);
          if (matchedBook) {
            recordBookAccess(matchedBook.id, matchedBook.title, firstBookCit.pageNumber ?? null);
          }
        }
      }
      setPendingContextMeta(null);
    } catch {
      setApiError('Unable to complete your question right now. Please try again.');
    } finally {
      abortControllerRef.current = null;
      inFlightSubmitRef.current = false;
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  };

  const handleRegenerateResponse = (assistantMsgId: string) => {
    if (isLoading || inFlightSubmitRef.current) return;
    const msgs = currentConv.messages;
    const idx = msgs.findIndex((m) => m.id === assistantMsgId);
    if (idx <= 0) return;

    let userPromptMsg: ChatMessage | undefined;
    for (let i = idx - 1; i >= 0; i--) {
      if (msgs[i].sender === 'user') {
        userPromptMsg = msgs[i];
        break;
      }
    }
    if (!userPromptMsg) return;

    const imageOverrides: GeminiTutorAttachment[] = (
      userPromptMsg.attachedImages?.length
        ? userPromptMsg.attachedImages
        : userPromptMsg.imageUrl
          ? [userPromptMsg.imageUrl]
          : []
    )
      .map((url, idxImg): GeminiTutorAttachment | null => {
        const b64 = extractBase64FromDataUrl(url);
        const mimeMatch = url.match(/^data:([^;]+);/);
        return b64
          ? {
              mimeType: mimeMatch ? mimeMatch[1] : 'image/png',
              dataBase64: b64,
              fileName: `attachment-${idxImg + 1}.png`,
            }
          : null;
      })
      .filter((x): x is GeminiTutorAttachment => x !== null);

    void sendMessage(userPromptMsg.content, {
      replaceAssistantMessageId: assistantMsgId,
      skipAppendUserMessage: true,
      skipFileClear: true,
      attachmentsOverride: imageOverrides.length > 0 ? imageOverrides : undefined,
    });
  };

  // Context handoff consumer (supports autoSend + module selection + question context)
  useEffect(() => {
    if (!pendingTutorContext) return;
    if (handledContextIdRef.current === pendingTutorContext.id) return;
    handledContextIdRef.current = pendingTutorContext.id;

    setTutorMode('chat');
    setShowBookDrawer(false);
    const nextModule: NexoraModuleId = pendingTutorContext.module || 'ai_tutor';
    setActiveModule(nextModule);

    const nextLevel = pendingTutorContext.classLevel
      ? normalizeAcademicLevel(pendingTutorContext.classLevel)
      : chatLevel;
    const nextSubject = pendingTutorContext.subjectId || chatSubject;
    const nextChapter = pendingTutorContext.chapterTitle || '';

    setChatLevel(nextLevel);
    if (pendingTutorContext.subjectId) setChatSubject(pendingTutorContext.subjectId);
    if (pendingTutorContext.chapterTitle) setChatChapter(pendingTutorContext.chapterTitle);

    const qMeta =
      pendingTutorContext.options ||
      pendingTutorContext.selectedAnswer ||
      pendingTutorContext.correctAnswer
        ? {
            options: pendingTutorContext.options,
            selectedAnswer: pendingTutorContext.selectedAnswer,
            correctAnswer: pendingTutorContext.correctAnswer,
          }
        : null;
    setPendingContextMeta(qMeta);

    const bannerLabel = pendingTutorContext.chapterTitle
      ? `Context loaded from ${pendingTutorContext.chapterTitle}`
      : 'Question context loaded';
    setContextBanner(
      pendingTutorContext.autoSend
        ? `${bannerLabel} — solved automatically below`
        : `${bannerLabel} — press Send or edit your question`
    );

    const promptVal = pendingTutorContext.questionText || pendingTutorContext.prompt;
    const shouldAuto = Boolean(pendingTutorContext.autoSend);
    setPendingTutorContext(null);

    if (shouldAuto && promptVal.trim()) {
      void sendMessage(pendingTutorContext.prompt || promptVal, {
        moduleId: nextModule,
        subjectId: nextSubject,
        chapterTitle: nextChapter,
        classLevel: nextLevel,
        options: qMeta?.options,
        selectedAnswer: qMeta?.selectedAnswer,
        correctAnswer: qMeta?.correctAnswer,
        skipFileClear: true,
      });
    } else {
      setInputText(pendingTutorContext.prompt);
      window.setTimeout(() => {
        chatInputRef.current?.focus();
      }, 60);
    }
  }, [pendingTutorContext]);

  const handleBookFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBookUploadError(null);
    setBookUploadSuccess(null);

    try {
      const result = await ingestDocumentFileInChunks(
        file,
        {
          title: bookTitleInput.trim() || undefined,
          classLevel: chatLevel,
          subjectId: (chatSubject === 'all' ? 'general' : chatSubject) as SubjectId | 'general',
          board: chatLevel.startsWith('jee') ? 'JEE' : 'ICSE',
          sourceType: 'user_local',
          uploadedByUid: firebaseUser?.uid,
        },
        (progress) => {
          if (isMountedRef.current) setBookIngestProgress(progress);
        }
      );

      await saveIndexedBook(result.metadata, result.chunks);
      await refreshKnowledgeIndex();
      recordBookAccess(result.metadata.id, result.metadata.title, 1);

      if (isMountedRef.current) {
        setBookTitleInput('');
        setBookIngestProgress(null);
        setBookUploadSuccess(
          `Indexed "${result.metadata.title}" (${result.metadata.totalPages} pages, ${result.metadata.chunkCount} searchable chunks).`
        );
      }
    } catch (err: any) {
      if (isMountedRef.current) {
        setBookIngestProgress(null);
        setBookUploadError(
          err?.message ||
            'Could not read text from this document. If this is an encrypted or scanned image-only PDF, try a selectable-text PDF or upload pages in Image Pro.'
        );
      }
    }
  };

  const handleRemoveAttachment = (attId: string) => {
    setAttachments((prev) => prev.filter((item) => item.id !== attId));
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const pickedFiles = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    setShowAttachMenu(false);
    if (pickedFiles.length === 0) return;

    setApiError(null);
    const remainingSlots = Math.max(0, MAX_TUTOR_ATTACHMENTS - attachments.length);
    if (remainingSlots === 0) {
      setApiError(`You can attach up to ${MAX_TUTOR_ATTACHMENTS} files per message.`);
      return;
    }

    const filesToProcess = pickedFiles.slice(0, remainingSlots);
    if (pickedFiles.length > remainingSlots) {
      setApiError(
        `Only the first ${remainingSlots} file(s) were added (max ${MAX_TUTOR_ATTACHMENTS} attachments).`
      );
    }

    for (const file of filesToProcess) {
      const check = validateTutorAttachmentFile({
        name: file.name,
        type: file.type,
        size: file.size,
      });

      if (!check.ok || !check.kind || !check.mimeType) {
        setApiError(check.error || 'Unsupported attachment.');
        continue;
      }

      const attId = `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const initialItem: TutorComposerAttachment = {
        id: attId,
        name: file.name,
        kind: check.kind,
        mimeType: check.mimeType,
        sizeBytes: file.size,
        sizeLabel: formatTutorAttachmentSize(file.size),
        dataBase64: '',
        status: 'processing',
        statusDetail: check.kind === 'image' ? 'Loading image...' : 'Reading document...',
      };

      setAttachments((prev) => [...prev, initialItem]);

      if (check.kind === 'image') {
        const reader = new FileReader();
        reader.onload = (event) => {
          const dataUrl = typeof event.target?.result === 'string' ? event.target.result : '';
          const b64 = extractBase64FromDataUrl(dataUrl);
          if (!isMountedRef.current) return;
          setAttachments((prev) =>
            prev.map((item) =>
              item.id === attId
                ? {
                    ...item,
                    dataUrl,
                    dataBase64: b64,
                    status: b64 ? 'ready' : 'error',
                    statusDetail: b64 ? 'Ready' : 'Failed to decode image',
                  }
                : item
            )
          );
        };
        reader.onerror = () => {
          if (!isMountedRef.current) return;
          setAttachments((prev) =>
            prev.map((item) =>
              item.id === attId
                ? { ...item, status: 'error', statusDetail: 'Read error' }
                : item
            )
          );
        };
        reader.readAsDataURL(file);
        continue;
      }

      // PDF or Text Document: read base64 (if <= 5 MB) + parse searchable chunks locally
      const readDocBase64 = (): Promise<string> =>
        file.size <= 5 * 1024 * 1024
          ? new Promise((resolve) => {
              const docReader = new FileReader();
              docReader.onload = () => {
                const resStr = typeof docReader.result === 'string' ? docReader.result : '';
                resolve(extractBase64FromDataUrl(resStr));
              };
              docReader.onerror = () => resolve('');
              docReader.readAsDataURL(file);
            })
          : Promise.resolve('');

      void (async () => {
        try {
          const [b64, result] = await Promise.all([
            readDocBase64(),
            ingestDocumentFileInChunks(file, {
              classLevel: chatLevel,
              subjectId: (chatSubject === 'all' ? 'general' : chatSubject) as
                | SubjectId
                | 'general',
              board: tutorBoard === 'JEE' ? 'JEE' : 'ICSE',
              sourceType: 'user_local',
              uploadedByUid: firebaseUser?.uid,
            }),
          ]);
          await saveIndexedBook(result.metadata, result.chunks).catch(() => {});
          await refreshKnowledgeIndex().catch(() => {});
          recordBookAccess(result.metadata.id, result.metadata.title, 1);

          const previewSnippet = result.chunks
            .slice(0, 6)
            .map((ch) => ch.text)
            .join('\n')
            .slice(0, 9000);

          if (!isMountedRef.current) return;
          setAttachments((prev) =>
            prev.map((item) =>
              item.id === attId
                ? {
                    ...item,
                    dataBase64: b64,
                    extractedText: previewSnippet,
                    status: b64 || previewSnippet ? 'ready' : 'error',
                    statusDetail: `${result.metadata.totalPages}p indexed`,
                  }
                : item
            )
          );
        } catch (err: any) {
          const b64Fallback = await readDocBase64();
          if (!isMountedRef.current) return;
          if (b64Fallback) {
            setAttachments((prev) =>
              prev.map((item) =>
                item.id === attId
                  ? {
                      ...item,
                      dataBase64: b64Fallback,
                      status: 'ready',
                      statusDetail: 'Attached for Cloud AI',
                    }
                  : item
              )
            );
          } else {
            setAttachments((prev) =>
              prev.map((item) =>
                item.id === attId
                  ? {
                      ...item,
                      status: 'error',
                      statusDetail: err?.message || 'Unable to parse document',
                    }
                  : item
              )
            );
          }
        }
      })();
    }
  };

  const handleNewChat = () => {
    stopSpeech();
    const levelLabel = formatAcademicLevelLabel(chatLevel);
    const newConv: Conversation = {
      id: `conv-${Date.now()}`,
      title: `${levelLabel} • ${activeModuleMeta.shortName}`,
      timestamp: 'Just now',
      moduleId: activeModule,
      messages: [
        {
          id: `m-${Date.now()}`,
          sender: 'assistant',
          moduleId: activeModule,
          engineBadge: activeModuleMeta.name,
          content: `New **${activeModuleMeta.name}** session ready for **${levelLabel}**. Ask a question, upload a textbook/PDF into Book Intelligence, or attach an image for OCR solving.`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          suggestedFollowUps: getStarterPromptsForModuleAndLevel(activeModule, chatLevel),
        },
      ],
    };
    setConversations((prev) => [newConv, ...prev]);
    setCurrentConvId(newConv.id);
    setApiError(null);
    setShowMobileHistory(false);
  };

  const handleClearCurrentChat = () => {
    stopSpeech();
    const levelLabel = formatAcademicLevelLabel(chatLevel);
    const freshAssistantMsg: ChatMessage = {
      id: `m-${Date.now()}`,
      sender: 'assistant',
      moduleId: activeModule,
      engineBadge: activeModuleMeta.name,
      content: `Cleared session for **${activeModuleMeta.name} (${levelLabel})**. Ready for your next question!`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      suggestedFollowUps: getStarterPromptsForModuleAndLevel(activeModule, chatLevel),
    };
    setConversations((prev) =>
      prev.map((c) =>
        c.id === currentConv.id
          ? { ...c, title: `${levelLabel} Discussion`, timestamp: 'Just now', messages: [freshAssistantMsg] }
          : c
      )
    );
    setApiError(null);
  };

  const deleteConversation = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (currentConvId === id) stopSpeech();
    if (firebaseUser?.uid) {
      void deleteTutorConversationFromFirestore(firebaseUser.uid, id).catch(() => {});
    }
    if (conversations.length <= 1) {
      handleNewChat();
      return;
    }
    const filtered = conversations.filter((c) => c.id !== id);
    setConversations(filtered);
    if (currentConvId === id) {
      setCurrentConvId(filtered[0].id);
    }
  };

  // Offline SVG Diagram + Topic Study PDF Studio handlers
  const handleGenerateDiagram = (presetTopic?: string) => {
    setDiagramError(null);
    const topic = (presetTopic ?? diagramPrompt).trim();
    if (!topic) {
      setDiagramError('Enter a topic or biological structure (e.g., Plant Cell, Nephron, Human Heart, Mitochondria).');
      return;
    }
    const bioSvg = generateBiologySvgDiagram(topic);
    const guideRes = runNexoraIntelligenceEngine({
      prompt: topic,
      moduleId: 'revision_assistant',
      subjectId: chatSubject as SubjectId | 'all',
      chapterTitle: chatChapter || undefined,
      classLevel: chatLevel,
      books: indexedBooks,
      bookChunks: indexedBookChunks,
      extraQuestions: bankQuestions,
    });

    const svgToUse = bioSvg?.svgMarkup || guideRes.svgDiagram;
    if (!svgToUse) {
      setDiagramError(
        'Offline labeled SVG diagrams currently support Plant Cell, Animal Cell, Human Heart, Nephron, Mitochondria, Photosynthesis/Leaf, Neuron, and Chloroplast — or generate a Topic Study Guide PDF right alongside!'
      );
      return;
    }

    const res: AiDiagramResult = {
      id: `diag-${Date.now()}`,
      title: bioSvg?.title || guideRes.diagramTitle || topic,
      summary: bioSvg?.caption || 'Labeled high-contrast ICSE STEM diagram rendered locally.',
      caption: bioSvg?.caption || '',
      svgCode: svgToUse,
      prompt: topic,
      styleMode: visualStyleMode,
      aspectRatio: visualAspectRatio,
      resolution: visualResolution,
    };
    setDiagramResult(res);
    setGeneratedGallery((prev) => [res, ...prev.slice(0, 7)]);
  };

  const handleGenerateTopicPdf = (presetTopic?: string) => {
    setTopicPdfError(null);
    const topic = (presetTopic ?? diagramPrompt).trim();
    if (!topic) {
      setTopicPdfError('Enter a chapter or topic title to synthesize a downloadable Study Guide PDF.');
      return;
    }
    const res = runNexoraIntelligenceEngine({
      prompt: topic,
      moduleId: 'revision_assistant',
      subjectId: chatSubject as SubjectId | 'all',
      chapterTitle: chatChapter || topic,
      classLevel: chatLevel,
      books: indexedBooks,
      bookChunks: indexedBookChunks,
      extraQuestions: bankQuestions,
    });

    setTopicPdfResult({
      id: `tpdf-${Date.now()}`,
      topic,
      markdown: res.answer,
      model: res.engineBadge,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    });
  };

  const handleGenerateTopicPdfAndImage = () => {
    handleGenerateTopicPdf();
    handleGenerateDiagram();
  };

  const handleDownloadDiagramSvg = (svgCode?: string, title?: string) => {
    const code = svgCode || diagramResult?.svgCode;
    if (!code) return;
    const blob = new Blob([code], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(title || diagramResult?.title || 'diagram').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadDiagramPng = () => {
    if (!diagramResult?.svgCode) return;
    const dims = getVisualDimensions(
      diagramResult.aspectRatio || visualAspectRatio,
      diagramResult.resolution || visualResolution
    );
    const svgBlob = new Blob([diagramResult.svgCode], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = dims.exportWidth;
      canvas.height = dims.exportHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((pngBlob) => {
          if (pngBlob) {
            const pngUrl = URL.createObjectURL(pngBlob);
            const a = document.createElement('a');
            a.href = pngUrl;
            a.download = `${diagramResult.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'visual'}.png`;
            a.click();
            URL.revokeObjectURL(pngUrl);
          }
        }, 'image/png');
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const triggerFileBlobDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  const showTemporaryExportFeedback = (message: string) => {
    setExportFeedback(message);
    window.setTimeout(() => {
      if (isMountedRef.current) setExportFeedback((prev) => (prev === message ? null : prev));
    }, 2600);
  };

  const handleExportConversationMarkdown = () => {
    const activeSubjectObj = SUBJECTS.find((s) => s.id === chatSubject);
    const md = buildConversationMarkdownExport({
      title: currentConv.title,
      messages: currentConv.messages,
      academicLevelLabel: formatAcademicLevelLabel(chatLevel),
      subjectLabel: activeSubjectObj ? activeSubjectObj.name : 'All Subjects',
      chapter: chatChapter || undefined,
      language,
      studentName: user?.name || 'NEXORA Scholar',
    });
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    triggerFileBlobDownload(blob, buildExportFileName(currentConv.title, 'md'));
    setShowExportMenu(false);
    showTemporaryExportFeedback('Exported Markdown (.md)');
  };

  const handleExportConversationPdf = () => {
    const activeSubjectObj = SUBJECTS.find((s) => s.id === chatSubject);
    const levelLabel = formatAcademicLevelLabel(chatLevel);
    const subjectLabel = activeSubjectObj ? activeSubjectObj.name : 'All Subjects';
    const validCount = currentConv.messages.filter((m) => !m.isError).length;
    const blob = buildMultiPageStudyPdfBlob({
      title: currentConv.title || 'NEXORA AI Study Notes',
      subtitle: `${levelLabel} | ${subjectLabel}${chatChapter ? ` | ${chatChapter}` : ''}`,
      badge: 'CONVERSATION STUDY NOTES',
      metaLine: `Student: ${user?.name || 'NEXORA Scholar'} | ${validCount} messages | Exported ${new Date().toISOString().slice(0, 10)}`,
      sections: conversationToPdfSections(currentConv.messages),
    });
    triggerFileBlobDownload(blob, buildExportFileName(currentConv.title, 'pdf'));
    setShowExportMenu(false);
    showTemporaryExportFeedback('Exported Study PDF (.pdf)');
  };

  const handleExportSingleMessagePdf = (msg: ChatMessage) => {
    const levelLabel = formatAcademicLevelLabel(chatLevel);
    const activeSubjectObj = SUBJECTS.find((s) => s.id === chatSubject);
    const subjectLabel = activeSubjectObj ? activeSubjectObj.name : 'All Subjects';
    const firstHeading =
      msg.content
        .split('\n')[0]
        ?.replace(/[*#$`]+/g, '')
        .trim()
        .slice(0, 64) || 'NEXORA AI Study Explanation';
    const blob = buildMultiPageStudyPdfBlob({
      title: firstHeading,
      subtitle: `${levelLabel} | ${subjectLabel}`,
      badge: 'AI EXPLANATION PDF',
      metaLine: `Student: ${user?.name || 'NEXORA Scholar'} | Generated ${new Date().toISOString().slice(0, 10)}`,
      sections: parseMarkdownIntoPdfSections(msg.content, 'NEXORA AI Explanation'),
    });
    triggerFileBlobDownload(blob, buildExportFileName(firstHeading, 'pdf', 'explanation'));
    showTemporaryExportFeedback('Saved Answer PDF');
  };

  const handleDownloadTopicPdf = () => {
    if (!topicPdfResult) return;
    const activeSubjectObj = SUBJECTS.find((s) => s.id === chatSubject);
    const subjectLabel = activeSubjectObj ? activeSubjectObj.name : 'All Subjects';
    const levelLabel = formatAcademicLevelLabel(chatLevel);
    const blob = buildMultiPageStudyPdfBlob({
      title: topicPdfResult.topic,
      subtitle: `${levelLabel} | ${subjectLabel} | NEXORA Verified Study Guide`,
      badge: 'TOPIC STUDY PDF',
      metaLine: `Prepared for: ${user?.name || 'NEXORA Scholar'} | ${new Date().toISOString().slice(0, 10)}`,
      sections: parseMarkdownIntoPdfSections(topicPdfResult.markdown, topicPdfResult.topic),
    });
    triggerFileBlobDownload(blob, buildExportFileName(topicPdfResult.topic, 'pdf', 'guide'));
    showTemporaryExportFeedback('Downloaded Topic PDF');
  };

  const handleDownloadTopicMarkdown = () => {
    if (!topicPdfResult) return;
    const blob = new Blob([topicPdfResult.markdown + '\n'], {
      type: 'text/markdown;charset=utf-8',
    });
    triggerFileBlobDownload(blob, buildExportFileName(topicPdfResult.topic, 'md', 'guide'));
    showTemporaryExportFeedback('Downloaded Topic Markdown');
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const availableChapters = CHAPTERS_DATA.filter(
    (c) => c.classLevel === chatLevel && (chatSubject === 'all' || c.subjectId === chatSubject)
  );

  const handleBackExit = () => {
    if (onExit) onExit();
    else setActiveView('dashboard');
  };

  const handleSelectPracticeOption = (msgId: string, q: Question, optionIdx: number) => {
    const key = `${msgId}__${q.id}`;
    if (practiceChecked[key]) return;
    setPracticeSelections((prev) => ({ ...prev, [key]: optionIdx }));
    setPracticeChecked((prev) => ({ ...prev, [key]: true }));
    const isCorrect = String(optionIdx) === String(q.correctAnswer);
    recordPracticeHistory({
      subjectId: q.subjectId,
      chapterTitle: q.chapterTitle,
      score: isCorrect ? 1 : 0,
      total: 1,
      moduleId: activeModule,
    });
  };

  return (
    <div
      data-chat-theme={chatTheme.id}
      className={`h-full w-full flex flex-col md:flex-row overflow-hidden relative transition-colors duration-200 ${tokens.shellBg}`}
    >
      {/* Hidden File Inputs (Multi-Image Gallery, Camera Photo, PDF/Docs, Unified Fallback) */}
      <input
        ref={fileInputRef}
        data-testid="chatbot-file-input"
        type="file"
        multiple
        accept="image/png,image/jpeg,image/jpg,image/webp,image/gif,.pdf,.txt,.md,.csv,.html,.htm"
        className="hidden"
        onChange={handleFileUpload}
      />
      <input
        ref={cameraInputRef}
        data-testid="chatbot-camera-input"
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleFileUpload}
      />
      <input
        ref={galleryInputRef}
        data-testid="chatbot-gallery-input"
        type="file"
        multiple
        accept="image/png,image/jpeg,image/jpg,image/webp,image/gif"
        className="hidden"
        onChange={handleFileUpload}
      />
      <input
        ref={docInputRef}
        data-testid="chatbot-doc-input"
        type="file"
        multiple
        accept=".pdf,.txt,.md,.csv,.html,.htm"
        className="hidden"
        onChange={handleFileUpload}
      />
      <input
        ref={bookFileInputRef}
        data-testid="book-intel-upload-input"
        type="file"
        accept=".pdf,.txt,.md,.csv,.html,.htm"
        className="hidden"
        onChange={handleBookFileUpload}
      />

      {showMobileHistory && (
        <div
          onClick={() => setShowMobileHistory(false)}
          className="fixed inset-0 bg-slate-900/50 z-30 md:hidden"
        />
      )}

      {/* 1. Conversations & Memory Sidebar */}
      <div
        className={`${
          showMobileHistory ? 'flex absolute inset-y-0 left-0 z-40 w-72 shadow-2xl' : 'hidden'
        } ${
          showDesktopHistory ? 'md:flex md:w-64' : 'md:hidden'
        } md:relative flex-col border-r p-3 shrink-0 transition-colors duration-200 ${tokens.sidebarBg} ${tokens.sidebarBorder}`}
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleNewChat}
            className={`flex-1 flex items-center justify-center gap-2 p-2.5 rounded-xl font-bold text-xs shadow-md hover:opacity-95 transition-all cursor-pointer ${tokens.sendButton}`}
          >
            <Plus className="w-4 h-4" />
            <span>New Session</span>
          </button>
          <button
            type="button"
            aria-label="Close chat history drawer"
            onClick={() => setShowMobileHistory(false)}
            className={`md:hidden p-2 rounded-xl cursor-pointer ${tokens.headerButton}`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 flex-1 overflow-y-auto space-y-1.5 pr-1">
          <p className={`px-2 text-[10px] font-bold uppercase tracking-wider ${tokens.sidebarSubtext}`}>
            Conversations ({conversations.length})
          </p>
          {conversations.map((c) => (
            <div
              key={c.id}
              className={`group flex items-center justify-between gap-1 px-2.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                currentConvId === c.id ? tokens.sidebarItemActive : tokens.sidebarItemInactive
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  if (c.id !== currentConvId) stopSpeech();
                  setCurrentConvId(c.id);
                  if (c.moduleId) setActiveModule(c.moduleId);
                  setTutorMode('chat');
                  setApiError(null);
                  setShowMobileHistory(false);
                }}
                className="flex-1 min-w-0 text-left truncate cursor-pointer focus:outline-none"
              >
                {c.title}
              </button>
              <button
                type="button"
                onClick={(e) => deleteConversation(c.id, e)}
                aria-label="Delete conversation"
                className="opacity-70 md:opacity-0 group-hover:opacity-100 p-1 hover:text-red-500 rounded transition-opacity cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}

          {/* Learning Memory Quick Summary */}
          {learningMemory.savedQuestions.length > 0 && (
            <div className="pt-3 mt-3 border-t border-slate-200/50 dark:border-slate-800/70 space-y-1.5">
              <p className={`px-2 text-[10px] font-bold uppercase tracking-wider ${tokens.sidebarSubtext}`}>
                Saved Bookmarks ({learningMemory.savedQuestions.length})
              </p>
              {learningMemory.savedQuestions.slice(0, 4).map((sq) => (
                <button
                  key={sq.questionId}
                  type="button"
                  onClick={() => {
                    setInputText(sq.question);
                    setShowMobileHistory(false);
                    chatInputRef.current?.focus();
                  }}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] truncate cursor-pointer ${tokens.sidebarItemInactive}`}
                >
                  {sq.question}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Language switch footer */}
        <div className={`pt-3 border-t flex items-center justify-between px-2 text-xs ${tokens.sidebarBorder}`}>
          <span className={`flex items-center gap-1 font-semibold ${tokens.sidebarSubtext}`}>
            <Languages className="w-3.5 h-3.5" />
            Language:
          </span>
          <div className={`flex p-0.5 rounded-lg text-[10px] font-bold ${tokens.tabStripBg}`}>
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`px-2 py-0.5 rounded cursor-pointer transition-colors ${
                language === 'en' ? tokens.tabActive : tokens.tabInactive
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLanguage('hi')}
              className={`px-2 py-0.5 rounded cursor-pointer transition-colors ${
                language === 'hi' ? tokens.tabActive : tokens.tabInactive
              }`}
            >
              हिंदी
            </button>
          </div>
        </div>
      </div>

      {/* 2. Main Unified Intelligence Engine Panel */}
      <div className={`flex-1 flex flex-col h-full min-h-0 min-w-0 transition-colors duration-200 ${tokens.threadBg}`}>
        {/* Chat Header */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 px-3 sm:px-5 py-2.5 border-b shrink-0 relative z-20 transition-colors duration-200 ${tokens.headerBg} ${tokens.headerBorder}`}
        >
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={handleBackExit}
              aria-label="Back to Dashboard"
              className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-bold transition-colors shrink-0 cursor-pointer ${tokens.headerButton}`}
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Back</span>
            </button>

            <button
              type="button"
              onClick={() => setShowMobileHistory(true)}
              aria-label="Toggle chat history"
              className={`md:hidden p-2 rounded-xl shrink-0 cursor-pointer ${tokens.headerButton}`}
            >
              <History className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setShowDesktopHistory((prev) => !prev)}
              aria-label="Toggle sidebar history"
              className={`hidden md:inline-flex p-2 rounded-xl shrink-0 cursor-pointer ${tokens.headerButton}`}
            >
              <PanelLeft className="w-4 h-4" />
            </button>

            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shadow-md shrink-0 ${tokens.assistantAvatar}`}>
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className={`font-bold text-sm truncate ${tokens.headerTitle}`}>
                {activeModuleMeta.name}
              </h3>
              <p className={`text-[11px] truncate max-w-[200px] sm:max-w-md ${tokens.headerSubtitle}`}>
                {formatAcademicLevelLabel(chatLevel)} • {activeModuleMeta.description}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 max-w-full">
            <div role="tablist" aria-label="AI Tutor Mode" className={`inline-flex p-1 rounded-xl ${tokens.tabStripBg}`}>
              <button
                type="button"
                role="tab"
                aria-selected={tutorMode === 'chat'}
                onClick={() => setTutorMode('chat')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                  tutorMode === 'chat' ? tokens.tabActive : tokens.tabInactive
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Intelligence Chat</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tutorMode === 'diagram'}
                onClick={() => {
                  stopSpeech();
                  setTutorMode('diagram');
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                  tutorMode === 'diagram' ? tokens.tabActive : tokens.tabInactive
                }`}
              >
                <Shapes className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Diagram &amp; Study PDF</span>
                <span className="sm:hidden">Studio</span>
              </button>
            </div>

            <ChatThemePicker currentThemeId={chatThemeId} onSelectTheme={handleThemeChange} />

            {tutorMode === 'chat' && (
              <>
                {speakingMessageId !== null && (
                  <button
                    type="button"
                    onClick={stopSpeech}
                    aria-label="Stop reading response"
                    data-testid="chatbot-header-stop-tts"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-rose-600/90 hover:bg-rose-600 text-white cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5 animate-pulse" />
                    <span>{speechState === 'paused' ? 'Paused' : 'Reading'}</span>
                    <Square className="w-3 h-3 fill-current" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setAutoReadEnabled((prev) => !prev)}
                  disabled={!ttsSupported}
                  aria-pressed={autoReadEnabled}
                  data-testid="chatbot-autoread-toggle"
                  title={ttsSupported ? 'Toggle auto-read responses' : 'Browser voice unavailable'}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 ${
                    autoReadEnabled ? tokens.accentSoftBox : tokens.headerButton
                  }`}
                >
                  {autoReadEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                  <span className="hidden lg:inline">{autoReadEnabled ? 'Auto-Read On' : 'Auto-Read'}</span>
                </button>

                <div className="relative shrink-0" ref={exportMenuRef}>
                  <button
                    type="button"
                    onClick={() => setShowExportMenu((prev) => !prev)}
                    aria-label="Export conversation study notes"
                    data-testid="chatbot-export-btn"
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      exportFeedback ? tokens.accentSoftBox : tokens.headerButton
                    }`}
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{exportFeedback || 'Export Notes'}</span>
                    <ChevronDown className="w-3 h-3 opacity-75" />
                  </button>

                  {showExportMenu && (
                    <div
                      role="menu"
                      data-testid="chatbot-export-menu"
                      className={`absolute right-0 mt-1.5 z-50 w-60 rounded-2xl border shadow-2xl p-1.5 space-y-1 ${tokens.cardSurface} ${tokens.cardBorder}`}
                    >
                      <button
                        type="button"
                        role="menuitem"
                        data-testid="chatbot-export-md-btn"
                        onClick={handleExportConversationMarkdown}
                        className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-start gap-2.5 cursor-pointer ${tokens.headerButton}`}
                      >
                        <FileText className="w-4 h-4 shrink-0 mt-0.5 text-indigo-500" />
                        <div>
                          <div className="font-bold">Export Markdown (.md)</div>
                          <div className={`text-[10px] ${tokens.metaText}`}>Full Q&amp;A study notes</div>
                        </div>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        data-testid="chatbot-export-pdf-btn"
                        onClick={handleExportConversationPdf}
                        className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-start gap-2.5 cursor-pointer ${tokens.headerButton}`}
                      >
                        <FileDown className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
                        <div>
                          <div className="font-bold">Export Study PDF (.pdf)</div>
                          <div className={`text-[10px] ${tokens.metaText}`}>Printable multi-page pack</div>
                        </div>
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleClearCurrentChat}
                  aria-label="Clear current chat"
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${tokens.headerButton}`}
                >
                  <Eraser className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Clear</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* ChatGPT-Style Compact Top Context Toolbar */}
        <div
          data-testid="tutor-selection-panel"
          className={`px-3 sm:px-5 py-2 border-b flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs shrink-0 ${tokens.contextBarBg} ${tokens.contextBarBorder}`}
        >
          <select
            aria-label="Answer Mode"
            data-testid="tutor-answer-mode-select"
            value={answerMode}
            onChange={(e) => setAnswerMode(normalizeTutorAnswerMode(e.target.value))}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold outline-none cursor-pointer ${tokens.contextSelect}`}
          >
            {TUTOR_ANSWER_MODES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Class Selection"
            data-testid="tutor-class-select"
            value={chatLevel}
            onChange={(e) => {
              const nextClass = normalizeTutorClassLevel(e.target.value);
              setChatLevel(nextClass);
              setExamPrep((prev) => normalizeExamPrepForClass(nextClass, prev));
              setChatChapter('');
            }}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold outline-none cursor-pointer ${tokens.contextSelect}`}
          >
            {TUTOR_CLASSES.map((cls) => (
              <option key={cls} value={cls}>
                Class {cls}
              </option>
            ))}
          </select>

          <select
            aria-label="Exam Preparation"
            data-testid="tutor-exam-select"
            value={examPrep}
            onChange={(e) => setExamPrep(normalizeExamPrepForClass(chatLevel, e.target.value))}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold outline-none cursor-pointer ${tokens.contextSelect}`}
          >
            {examOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>

          <select
            aria-label="Board Selection"
            data-testid="tutor-board-select"
            value={tutorBoard}
            onChange={(e) => setTutorBoard(e.target.value as GeminiTutorBoard)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold outline-none cursor-pointer ${tokens.contextSelect}`}
          >
            {TUTOR_BOARDS.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>

          <select
            aria-label="Subject Selection"
            data-testid="tutor-subject-select"
            value={chatSubject}
            onChange={(e) => {
              setChatSubject(e.target.value);
              setChatChapter('');
            }}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold outline-none cursor-pointer ${tokens.contextSelect}`}
          >
            {TUTOR_SUBJECTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            data-testid="tutor-books-drawer-toggle"
            onClick={() => setShowBookDrawer((p) => !p)}
            className={`ml-auto inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
              showBookDrawer ? tokens.accentSoftBox : tokens.headerButton
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Books ({indexedBooks.length})</span>
          </button>
        </div>

        {/* Diagram & Study PDF Studio Tab */}
        {tutorMode === 'diagram' ? (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="max-w-4xl mx-auto space-y-5">
              <div className={`p-5 sm:p-6 rounded-3xl border space-y-4 ${tokens.cardSurface} ${tokens.cardBorder}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className={`text-base sm:text-lg font-extrabold ${tokens.headerTitle}`}>
                        Offline STEM Diagram &amp; Study PDF Studio
                      </h2>
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${tokens.accentSoftBox}`}>
                        100% Local • No API Key Required
                      </span>
                    </div>
                    <p className={`text-xs mt-1 ${tokens.headerSubtitle}`}>
                      Generate crisp labeled Biology SVG diagrams and curriculum-grounded Study Guide PDFs directly in your browser.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveView('imagestudio')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 cursor-pointer ${tokens.headerButton}`}
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>NEXORA Image Pro</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Preset Biology/STEM Diagram chips */}
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Plant Cell',
                    'Animal Cell',
                    'Human Heart',
                    'Nephron',
                    'Mitochondria',
                    'Photosynthesis Leaf Cross Section',
                    'Neuron',
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setDiagramPrompt(preset);
                        handleGenerateDiagram(preset);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${tokens.headerButton}`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {VISUAL_STYLE_OPTIONS.slice(0, 4).map((opt) => {
                    const active = visualStyleMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setVisualStyleMode(opt.id)}
                        className={`px-3 py-2 rounded-xl text-left text-xs transition-all cursor-pointer border ${
                          active
                            ? `${tokens.sendButton} border-transparent shadow-sm`
                            : `${tokens.contextSelect}`
                        }`}
                      >
                        <div className="font-bold truncate">{opt.label}</div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-col lg:flex-row gap-2">
                  <input
                    type="text"
                    data-testid="studio-topic-input"
                    value={diagramPrompt}
                    onChange={(e) => setDiagramPrompt(e.target.value)}
                    placeholder="Enter topic e.g. Plant Cell, Human Heart, Refraction, Newton's Laws..."
                    className={`flex-1 px-4 py-2.5 rounded-xl text-xs sm:text-sm outline-none ${tokens.contextSelect}`}
                  />
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      data-testid="studio-generate-image-btn"
                      onClick={() => handleGenerateDiagram()}
                      className={`px-4 py-2.5 rounded-xl text-xs font-bold shadow-md flex items-center justify-center gap-1.5 cursor-pointer ${tokens.sendButton}`}
                    >
                      <ImageIcon className="w-4 h-4" />
                      <span>Render SVG Diagram</span>
                    </button>
                    <button
                      type="button"
                      data-testid="studio-make-pdf-btn"
                      onClick={() => handleGenerateTopicPdf()}
                      className={`px-4 py-2.5 rounded-xl text-xs font-bold shadow-md flex items-center justify-center gap-1.5 cursor-pointer ${tokens.primaryBadgeBtn}`}
                    >
                      <FileDown className="w-4 h-4" />
                      <span>Build Study Guide PDF</span>
                    </button>
                    <button
                      type="button"
                      data-testid="studio-make-both-btn"
                      onClick={handleGenerateTopicPdfAndImage}
                      className={`px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${tokens.accentSoftBox}`}
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      <span>Both</span>
                    </button>
                  </div>
                </div>

                {(diagramError || topicPdfError) && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-xs font-semibold text-amber-800 dark:text-amber-200 flex items-center gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{diagramError || topicPdfError}</span>
                  </div>
                )}
              </div>

              {topicPdfResult && (
                <div
                  data-testid="studio-topic-pdf-card"
                  className={`p-5 sm:p-6 rounded-3xl border shadow-sm space-y-4 ${tokens.cardSurface} ${tokens.cardBorder}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className={`font-extrabold text-base ${tokens.headerTitle}`}>
                        Study Guide: {topicPdfResult.topic}
                      </h3>
                      <p className={`text-xs mt-0.5 ${tokens.headerSubtitle}`}>
                        Synthesized by {topicPdfResult.model}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        data-testid="studio-download-topic-pdf-btn"
                        onClick={handleDownloadTopicPdf}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${tokens.primaryBadgeBtn}`}
                      >
                        <FileDown className="w-3.5 h-3.5" />
                        <span>Download PDF</span>
                      </button>
                      <button
                        type="button"
                        data-testid="studio-download-topic-md-btn"
                        onClick={handleDownloadTopicMarkdown}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer ${tokens.headerButton}`}
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Markdown (.md)</span>
                      </button>
                    </div>
                  </div>
                  <div className={`p-4 rounded-2xl border max-h-[380px] overflow-y-auto text-xs sm:text-sm ${tokens.assistantBubble}`}>
                    <MathRenderer content={topicPdfResult.markdown} isDarkSurface={chatTheme.isDarkSurface} />
                  </div>
                </div>
              )}

              {diagramResult && (
                <div
                  data-testid="studio-visual-card"
                  className={`p-5 sm:p-6 rounded-3xl border shadow-sm space-y-4 ${tokens.cardSurface} ${tokens.cardBorder}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className={`font-extrabold text-base ${tokens.headerTitle}`}>
                        {diagramResult.title}
                      </h3>
                      <p className={`text-xs mt-0.5 ${tokens.headerSubtitle}`}>{diagramResult.summary}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleDownloadDiagramPng}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${tokens.primaryBadgeBtn}`}
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Export PNG</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadDiagramSvg()}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${tokens.headerButton}`}
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>SVG</span>
                      </button>
                    </div>
                  </div>
                  {diagramResult.svgCode && (
                    <div
                      data-testid="diagram-svg-preview"
                      className="w-full rounded-2xl overflow-hidden border border-slate-800 bg-slate-950 p-3 flex items-center justify-center"
                      dangerouslySetInnerHTML={{ __html: diagramResult.svgCode }}
                    />
                  )}
                </div>
              )}

              {generatedGallery.length > 1 && (
                <div className={`p-4 rounded-3xl border space-y-3 ${tokens.cardSurface} ${tokens.cardBorder}`}>
                  <p className={`text-xs font-bold ${tokens.headerTitle}`}>
                    Session Visuals ({generatedGallery.length})
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {generatedGallery.map((item) => (
                      <button
                        key={item.id || item.title}
                        type="button"
                        onClick={() => setDiagramResult(item)}
                        className={`p-2.5 rounded-xl border text-left cursor-pointer ${
                          diagramResult?.id === item.id ? tokens.accentSoftBox : tokens.contextSelect
                        }`}
                      >
                        <p className="text-[11px] font-bold truncate">{item.title}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Honest Module Disclosure Banner for AI Pro */}
            {activeModuleMeta.honestNotice && (
              <div
                data-testid="nexora-aipro-disclosure"
                className="mx-4 sm:mx-6 mt-2.5 px-3.5 py-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs flex items-start gap-2 text-indigo-900 dark:text-indigo-200 shrink-0"
              >
                <Cpu className="w-4 h-4 shrink-0 mt-0.5 text-indigo-600 dark:text-indigo-400" />
                <span>{activeModuleMeta.honestNotice}</span>
              </div>
            )}

            {/* Book Intelligence Manager Drawer */}
            {showBookDrawer && (
              <div
                data-testid="book-intelligence-drawer"
                className={`mx-4 sm:mx-6 mt-3 p-4 rounded-2xl border space-y-3 shrink-0 max-h-72 overflow-y-auto ${tokens.cardSurface} ${tokens.cardBorder}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className={`text-xs sm:text-sm font-extrabold flex items-center gap-2 ${tokens.headerTitle}`}>
                      <BookOpen className="w-4 h-4 text-indigo-500" />
                      <span>NEXORA Book Intelligence — Persistent Indexed Textbooks ({indexedBooks.length})</span>
                    </h4>
                    <p className={`text-[11px] ${tokens.metaText}`}>
                      Upload PDFs or study notes (.pdf, .txt, .md, .csv). Books stay saved in IndexedDB across reloads and provide verified chapter &amp; page citations.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowBookDrawer(false)}
                    className={`p-1 rounded-lg cursor-pointer ${tokens.headerButton}`}
                    aria-label="Close book manager"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={bookTitleInput}
                    onChange={(e) => setBookTitleInput(e.target.value)}
                    placeholder="Optional Book Title (e.g. Concise Physics Class 9)"
                    className={`flex-1 px-3 py-2 rounded-xl text-xs outline-none ${tokens.contextSelect}`}
                  />
                  <button
                    type="button"
                    data-testid="book-intel-upload-btn"
                    onClick={() => bookFileInputRef.current?.click()}
                    disabled={Boolean(bookIngestProgress)}
                    className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50 ${tokens.sendButton}`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{bookIngestProgress ? `${bookIngestProgress.percent}% Indexing...` : 'Upload & Index PDF / Notes'}</span>
                  </button>
                </div>

                {bookIngestProgress && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-semibold">
                      <span>{bookIngestProgress.message}</span>
                      <span>{bookIngestProgress.percent}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-indigo-600 transition-all"
                        style={{ width: `${bookIngestProgress.percent}%` }}
                      />
                    </div>
                  </div>
                )}

                {bookUploadError && (
                  <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-200">
                    {bookUploadError}
                  </div>
                )}

                {bookUploadSuccess && (
                  <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-200">
                    {bookUploadSuccess}
                  </div>
                )}

                {indexedBooks.length === 0 ? (
                  <p className={`text-xs py-1 ${tokens.metaText}`}>
                    No textbooks indexed yet. Upload a PDF or notes file above to cite exact chapters and page numbers in your answers.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {indexedBooks.map((book) => (
                      <div
                        key={book.id}
                        className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 text-xs ${tokens.contextSelect}`}
                      >
                        <div className="min-w-0">
                          <p className="font-bold truncate">{book.title}</p>
                          <p className={`text-[10px] truncate ${tokens.metaText}`}>
                            {book.totalPages} {book.totalPages === 1 ? 'section' : 'pages'} • {book.chunkCount} chunks • {book.sourceType === 'admin_shared' ? 'Admin Shared' : 'Local IndexedDB'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveModule('book_intelligence');
                              setInputText(`Summarize key definitions and concepts from ${book.title}`);
                              setShowBookDrawer(false);
                              chatInputRef.current?.focus();
                            }}
                            className="px-2 py-1 rounded-lg bg-indigo-600 text-white text-[10px] font-bold cursor-pointer"
                          >
                            Ask
                          </button>
                          {book.sourceType !== 'admin_shared' && (
                            <button
                              type="button"
                              aria-label={`Remove ${book.title}`}
                              onClick={() => void deleteUserIndexedBook(book.id)}
                              className="p-1 text-rose-500 hover:bg-rose-500/10 rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Friendly Tutor Notice Banner */}
            {apiError && (
              <div
                data-testid="chatbot-api-error-banner"
                className={`mx-4 sm:mx-6 mt-3 p-3.5 rounded-2xl border flex items-center justify-between gap-3 text-xs shrink-0 ${tokens.errorBubble}`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{apiError}</span>
                </div>
                <button type="button" onClick={() => setApiError(null)} className="p-1 rounded-lg cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Voice Notice */}
            {ttsNotice && (
              <div
                role="status"
                data-testid="chatbot-tts-notice"
                className={`mx-4 sm:mx-6 mt-3 px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-3 text-xs shrink-0 ${tokens.accentSoftBox}`}
              >
                <div className="flex items-center gap-2">
                  <VolumeX className="w-4 h-4 shrink-0" />
                  <span>{ttsNotice}</span>
                </div>
                <button type="button" onClick={() => setTtsNotice(null)} className="p-1 rounded-lg cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Messages Stream */}
            <div ref={messagesContainerRef} className="flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-6 space-y-6">
              {currentConv.messages.map((msg) => {
                const isUser = msg.sender === 'user';
                const isBookmarked = learningMemory.savedQuestions.some((sq) => sq.questionId === msg.id);

                return (
                  <div
                    key={msg.id}
                    className={`flex gap-3 max-w-3xl min-w-0 ${isUser ? 'ml-auto flex-row-reverse' : 'mr-auto'}`}
                  >
                    {!isUser && (
                      <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-sm mt-1 ${tokens.assistantAvatar}`}>
                        <Sparkles className="w-4 h-4" />
                      </div>
                    )}

                    <div className={`space-y-2 min-w-0 max-w-full ${isUser ? 'items-end' : 'items-start'}`}>
                      {(msg.attachedImages?.length || msg.imageUrl) && (
                        <div className={`flex flex-wrap gap-2 ${isUser ? 'justify-end' : 'justify-start'}`}>
                          {(msg.attachedImages?.length ? msg.attachedImages : [msg.imageUrl!]).map(
                            (imgSrc, imgIdx) => (
                              <div
                                key={`${msg.id}-img-${imgIdx}`}
                                className={`overflow-hidden rounded-2xl border max-w-[220px] shadow-md ${tokens.cardBorder}`}
                              >
                                <img
                                  src={imgSrc}
                                  alt={`Uploaded question ${imgIdx + 1}`}
                                  className="w-full max-h-48 object-cover"
                                />
                              </div>
                            )
                          )}
                        </div>
                      )}

                      {msg.attachedFileNames && msg.attachedFileNames.length > 0 && (
                        <div className={`flex flex-wrap gap-1.5 ${isUser ? 'justify-end' : 'justify-start'}`}>
                          {msg.attachedFileNames.map((fname, fIdx) => (
                            <span
                              key={`${msg.id}-doc-${fIdx}`}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-semibold border ${tokens.accentSoftBox}`}
                            >
                              <FileText className="w-3 h-3 shrink-0" />
                              <span className="truncate max-w-[180px]">{fname}</span>
                            </span>
                          ))}
                        </div>
                      )}

                      {!isUser && msg.engineBadge && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${tokens.accentSoftBox}`}>
                            {msg.engineBadge}
                          </span>
                          {msg.citations?.map((cit, cIdx) => (
                            <span
                              key={cIdx}
                              className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 text-[10px] font-bold"
                            >
                              {cit.sourceLabel}
                            </span>
                          ))}
                        </div>
                      )}

                      <div
                        className={`p-4 sm:p-5 rounded-2xl text-xs sm:text-sm leading-relaxed break-words overflow-x-auto transition-colors duration-200 ${
                          isUser
                            ? `${tokens.userBubble} rounded-tr-xs`
                            : msg.isError
                            ? `${tokens.errorBubble} rounded-tl-xs`
                            : `${tokens.assistantBubble} rounded-tl-xs`
                        }`}
                      >
                        {isUser ? (
                          <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                        ) : (
                          <MathRenderer
                            content={msg.content}
                            isDarkSurface={msg.isError ? undefined : chatTheme.isDarkSurface}
                          />
                        )}

                        {/* Honest AI Pro Notice inside bubble if present */}
                        {!isUser && msg.honestDisclosure && (
                          <p className={`mt-3 pt-2 border-t text-[11px] opacity-80 ${tokens.cardBorder}`}>
                            {msg.honestDisclosure}
                          </p>
                        )}

                        {/* Inline Biology SVG Diagram Card */}
                        {!isUser && msg.svgDiagram && (
                          <div
                            data-testid="chatbot-inline-svg"
                            className="mt-4 p-3 rounded-2xl bg-slate-950 border border-slate-800 space-y-2"
                          >
                            <div className="flex items-center justify-between text-xs text-slate-200 font-bold">
                              <span>{msg.diagramTitle || 'Labeled STEM Diagram'}</span>
                              <button
                                type="button"
                                onClick={() => handleDownloadDiagramSvg(msg.svgDiagram, msg.diagramTitle)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] cursor-pointer"
                              >
                                <Download className="w-3 h-3" />
                                <span>SVG</span>
                              </button>
                            </div>
                            <div
                              className="w-full overflow-x-auto flex justify-center"
                              dangerouslySetInnerHTML={{ __html: msg.svgDiagram }}
                            />
                          </div>
                        )}

                        {/* Interactive Practice Questions */}
                        {!isUser && msg.practiceQuestions && msg.practiceQuestions.length > 0 && (
                          <div className="mt-4 space-y-3 pt-3 border-t border-slate-200/30">
                            {msg.practiceQuestions.map((pq, pIdx) => {
                              const pKey = `${msg.id}__${pq.id}`;
                              const picked = practiceSelections[pKey];
                              const checked = practiceChecked[pKey];
                              const rightIdx = Number(pq.correctAnswer);
                              return (
                                <div
                                  key={pq.id}
                                  className="p-3 rounded-xl bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 space-y-2 text-xs"
                                >
                                  <p className="font-bold">
                                    Q{pIdx + 1}. {pq.text}
                                  </p>
                                  {pq.options && (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                      {pq.options.map((opt, oIdx) => {
                                        const isPicked = picked === oIdx;
                                        const isRight = oIdx === rightIdx;
                                        return (
                                          <button
                                            key={oIdx}
                                            type="button"
                                            disabled={checked}
                                            onClick={() => handleSelectPracticeOption(msg.id, pq, oIdx)}
                                            className={`text-left px-2.5 py-2 rounded-lg border font-semibold flex items-center justify-between gap-2 cursor-pointer ${
                                              checked
                                                ? isRight
                                                  ? 'bg-emerald-500/20 border-emerald-500 text-emerald-700 dark:text-emerald-200'
                                                  : isPicked
                                                  ? 'bg-rose-500/20 border-rose-500 text-rose-700 dark:text-rose-200'
                                                  : 'opacity-65 border-transparent'
                                                : 'hover:border-indigo-400 border-black/10 dark:border-white/10'
                                            }`}
                                          >
                                            <span>{String.fromCharCode(65 + oIdx)}. {opt}</span>
                                            {checked && isRight && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
                                            {checked && isPicked && !isRight && <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  )}
                                  {checked && (
                                    <p className="text-[11px] opacity-90 pt-1">
                                      <strong>Explanation:</strong> {pq.explanation}
                                    </p>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className={`flex flex-wrap items-center gap-2 px-1 text-[10px] ${tokens.metaText} ${isUser ? 'justify-end' : ''}`}>
                        <span>{msg.timestamp}</span>
                        {!isUser && !msg.isError && (
                          <>
                            <button
                              type="button"
                              onClick={() => copyToClipboard(msg.content, msg.id)}
                              aria-label="Copy response"
                              className={`p-0.5 rounded transition-colors cursor-pointer ${tokens.copyButton}`}
                            >
                              {copiedId === msg.id ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                toggleBookmarkQuestion({
                                  id: msg.id,
                                  questionText: msg.content.split('\n')[0]?.slice(0, 120) || 'Saved Answer',
                                  subjectId: chatSubject,
                                  chapterTitle: chatChapter || undefined,
                                  answerSummary: msg.content.slice(0, 300),
                                })
                              }
                              aria-label="Bookmark answer"
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-bold cursor-pointer ${
                                isBookmarked ? tokens.accentSoftBox : tokens.copyButton
                              }`}
                            >
                              <Bookmark className="w-3 h-3" />
                              <span>{isBookmarked ? 'Saved' : 'Save'}</span>
                            </button>

                            {speakingMessageId === msg.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleToggleMessageSpeech(msg.id, msg.content)}
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-bold cursor-pointer ${tokens.accentSoftBox}`}
                                >
                                  {speechState === 'paused' ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                                  <span>{speechState === 'paused' ? 'Resume' : 'Pause'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={stopSpeech}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-bold cursor-pointer bg-rose-500/15 text-rose-600"
                                >
                                  <Square className="w-2.5 h-2.5 fill-current" />
                                  <span>Stop</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={handleCycleSpeechRate}
                                  className={`px-1.5 py-0.5 rounded-md font-bold cursor-pointer ${tokens.copyButton}`}
                                >
                                  {speechRate}x
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={!ttsSupported}
                                onClick={() => handleToggleMessageSpeech(msg.id, msg.content)}
                                data-testid={`chatbot-tts-btn-${msg.id}`}
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-bold cursor-pointer disabled:opacity-40 ${tokens.copyButton}`}
                              >
                                <Volume2 className="w-3 h-3" />
                                <span>Listen</span>
                              </button>
                            )}

                            <button
                              type="button"
                              data-testid={`chatbot-msg-pdf-btn-${msg.id}`}
                              onClick={() => handleExportSingleMessagePdf(msg)}
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-bold cursor-pointer ${tokens.copyButton}`}
                            >
                              <FileDown className="w-3 h-3" />
                              <span>Save PDF</span>
                            </button>

                            {msg.id.startsWith('bot-') && (
                              <button
                                type="button"
                                disabled={isLoading}
                                data-testid={`chatbot-regenerate-btn-${msg.id}`}
                                onClick={() => handleRegenerateResponse(msg.id)}
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-bold cursor-pointer disabled:opacity-40 ${tokens.copyButton}`}
                              >
                                <RefreshCw className="w-3 h-3" />
                                <span>Regenerate</span>
                              </button>
                            )}
                          </>
                        )}
                      </div>

                      {!isUser && msg.suggestedFollowUps && msg.suggestedFollowUps.length > 0 && (
                        <div className="pt-2 flex flex-wrap gap-2">
                          {msg.suggestedFollowUps.map((sug, sIdx) => (
                            <button
                              key={sIdx}
                              type="button"
                              onClick={() => void sendMessage(sug)}
                              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors text-left cursor-pointer ${tokens.followUpChip}`}
                            >
                              <span>{sug}</span>
                              <ArrowRight className="w-3 h-3 shrink-0" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {isLoading && (
                <div className="flex gap-3 max-w-3xl mr-auto min-w-0">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-1 ${tokens.assistantAvatar}`}>
                    <Sparkles className="w-4 h-4 animate-spin" />
                  </div>
                  <div className={`p-4 rounded-2xl text-xs flex items-center gap-3 ${tokens.loadingCard}`}>
                    <span>{statusLabel}</span>
                    <button
                      type="button"
                      onClick={handleStopGenerating}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-500 font-bold hover:bg-rose-500/25 cursor-pointer"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      <span>Stop</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Multi-Attachment Inline Previews */}
            {attachments.length > 0 && (
              <div
                data-testid="composer-attachments-strip"
                className={`px-3 sm:px-5 py-2.5 border-t flex items-center gap-2.5 overflow-x-auto shrink-0 ${tokens.contextBarBg} ${tokens.composerBarBorder}`}
              >
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    data-testid={`composer-attachment-chip-${att.id}`}
                    className={`relative flex items-center gap-2.5 px-2.5 py-2 rounded-xl border shrink-0 max-w-[240px] ${tokens.cardSurface} ${tokens.cardBorder}`}
                  >
                    {att.kind === 'image' && att.dataUrl ? (
                      <img
                        src={att.dataUrl}
                        alt={att.name}
                        className="w-10 h-10 rounded-lg object-cover border border-slate-300/40 shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-lg bg-indigo-500/20 text-indigo-400 flex items-center justify-center border border-indigo-500/30 shrink-0">
                        <FileText className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0 pr-5 text-[11px]">
                      <p className={`font-bold truncate ${tokens.headerTitle}`}>{att.name}</p>
                      <p className={`truncate ${att.status === 'error' ? 'text-rose-500' : tokens.metaText}`}>
                        {att.sizeLabel} • {att.statusDetail || 'Ready'}
                      </p>
                    </div>
                    <button
                      type="button"
                      data-testid={`remove-attachment-${att.id}`}
                      aria-label={`Remove ${att.name}`}
                      onClick={() => handleRemoveAttachment(att.id)}
                      className="absolute top-1.5 right-1.5 p-1 rounded-lg hover:bg-rose-500/15 text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Context Loaded Banner */}
            {contextBanner && (
              <div
                data-testid="tutor-context-banner"
                className={`mx-3 sm:mx-4 mb-2 px-3 py-2 rounded-xl border text-xs flex items-center justify-between gap-2 ${tokens.accentSoftBox}`}
              >
                <span className="font-semibold truncate">{contextBanner}</span>
                <button
                  type="button"
                  onClick={() => setContextBanner(null)}
                  aria-label="Dismiss context banner"
                  className="p-0.5 rounded hover:opacity-75 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Fixed Bottom ChatGPT-Style Composer */}
            <div
              className={`p-3 sm:p-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t shrink-0 relative z-20 transition-colors duration-200 ${tokens.composerBarBg} ${tokens.composerBarBorder}`}
            >
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessage();
                }}
                className={`flex items-end gap-1.5 sm:gap-2 rounded-2xl p-2 shadow-inner transition-colors duration-200 ${tokens.composerBox}`}
              >
                {/* Attach Popover Button */}
                <div className="relative shrink-0" ref={attachMenuRef}>
                  <button
                    type="button"
                    onClick={() => setShowAttachMenu((prev) => !prev)}
                    title="Attach Camera photo, Gallery images, or PDF notes"
                    aria-label="Attach study file or image"
                    aria-expanded={showAttachMenu}
                    data-testid="chatbot-attach-btn"
                    className={`p-2 rounded-xl transition-colors cursor-pointer ${
                      showAttachMenu ? tokens.accentSoftBox : tokens.composerIconBtn
                    }`}
                  >
                    <Paperclip className="w-5 h-5" />
                  </button>

                  {showAttachMenu && (
                    <div
                      role="menu"
                      data-testid="chatbot-attach-menu"
                      className={`absolute left-0 bottom-12 z-50 w-60 rounded-2xl border shadow-2xl p-1.5 space-y-1 ${tokens.popoverBg} ${tokens.popoverBorder}`}
                    >
                      <button
                        type="button"
                        role="menuitem"
                        data-testid="attach-option-camera"
                        onClick={() => {
                          setShowAttachMenu(false);
                          cameraInputRef.current?.click();
                        }}
                        className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center gap-2.5 cursor-pointer ${tokens.popoverItemHover}`}
                      >
                        <Camera className="w-4 h-4 text-cyan-400 shrink-0" />
                        <div>
                          <div className="font-bold">Take Photo (Camera)</div>
                          <div className={`text-[10px] ${tokens.metaText}`}>Snap textbook question</div>
                        </div>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        data-testid="attach-option-gallery"
                        onClick={() => {
                          setShowAttachMenu(false);
                          galleryInputRef.current?.click();
                        }}
                        className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center gap-2.5 cursor-pointer ${tokens.popoverItemHover}`}
                      >
                        <ImageIcon className="w-4 h-4 text-purple-400 shrink-0" />
                        <div>
                          <div className="font-bold">Upload Images (Multi)</div>
                          <div className={`text-[10px] ${tokens.metaText}`}>PNG, JPG, WEBP up to {MAX_TUTOR_ATTACHMENTS}</div>
                        </div>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        data-testid="attach-option-document"
                        onClick={() => {
                          setShowAttachMenu(false);
                          docInputRef.current?.click();
                        }}
                        className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center gap-2.5 cursor-pointer ${tokens.popoverItemHover}`}
                      >
                        <FolderOpen className="w-4 h-4 text-emerald-400 shrink-0" />
                        <div>
                          <div className="font-bold">Upload PDF / Notes</div>
                          <div className={`text-[10px] ${tokens.metaText}`}>Ask questions &amp; summarize</div>
                        </div>
                      </button>
                    </div>
                  )}
                </div>

                <textarea
                  ref={chatInputRef}
                  rows={1}
                  data-testid="chatbot-prompt-input"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void sendMessage();
                    }
                  }}
                  placeholder="Ask anything — ICSE, JEE, math, science, or attach images & PDFs..."
                  className={`flex-1 bg-transparent text-xs sm:text-sm outline-none px-2 py-2 font-medium resize-none max-h-36 leading-snug ${tokens.composerInput}`}
                />

                <button
                  type="button"
                  data-testid="chatbot-voice-input-btn"
                  onClick={handleToggleVoiceInput}
                  disabled={!voiceInputSupported}
                  title={voiceInputSupported ? 'Voice input' : 'Voice dictation unavailable in this browser'}
                  aria-label="Voice input"
                  className={`p-2 rounded-xl transition-colors cursor-pointer disabled:opacity-40 shrink-0 ${
                    isListening ? 'bg-rose-500 text-white animate-pulse' : tokens.composerIconBtn
                  }`}
                >
                  {isListening ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                </button>

                {isLoading ? (
                  <button
                    key="stop-generating-btn"
                    type="button"
                    data-testid="chatbot-stop-btn"
                    aria-label="Stop generating"
                    onClick={handleStopGenerating}
                    className="px-3.5 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 bg-rose-600 hover:bg-rose-500 text-white cursor-pointer shrink-0"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span className="hidden sm:inline">Stop</span>
                  </button>
                ) : (
                  <button
                    key="send-message-btn"
                    type="submit"
                    data-testid="chatbot-send-btn"
                    aria-label="Send message"
                    disabled={
                      hasProcessingAttachment || (!inputText.trim() && attachments.length === 0)
                    }
                    className={`px-3.5 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0 ${tokens.sendButton}`}
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Send</span>
                  </button>
                )}
              </form>
              <div className={`mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px] px-2 ${tokens.metaText}`}>
                <span data-testid="tutor-connection-status">
                  AI Tutor • {connectionStateLabel}
                </span>
                <span>
                  Class {chatLevel} • {examPrep} • {tutorBoard} • {answerMode === 'fast' ? 'Fast Answer' : 'Deep Answer'}
                </span>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
