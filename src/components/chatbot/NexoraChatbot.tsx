import React, { useState, useRef, useEffect } from 'react';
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
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { MathRenderer } from '../common/MathRenderer';
import { AiDiagramResult, ChatMessage } from '../../types';
import { CHAPTERS_DATA, SUBJECTS } from '../../data/mockData';
import {
  formatAcademicLevelLabel,
  normalizeAcademicLevel,
} from '../../utils/chatPromptBuilder';
import {
  ASPECT_RATIO_DIMENSIONS,
  getVisualDimensions,
  sanitizeSvgForAspectRatio,
  VISUAL_STYLE_OPTIONS,
  type AiAspectRatio,
  type AiResolutionPreset,
  type AiVisualStyleMode,
} from '../../utils/aiRouter';
import { parseJsonResponseSafe } from '../../utils/safeJsonFetch';
import { getOptionalFirebaseAuthHeaders } from '../../services/authHeaders';
import {
  ChatJobStage,
  ChatJobStatus,
  computeRetryDelayMs,
  consumeSseBuffer,
  containsTechnicalErrorLeak,
  createClientRequestId,
  formatElapsedThinkingTime,
  getPollDelayMs,
  getThinkingStageLabel,
  shouldGiveUpPolling,
  toUserSafeChatError,
} from '../../utils/chatResilience';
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
  buildTopicStudyPdfPrompt,
  conversationToPdfSections,
  parseMarkdownIntoPdfSections,
} from '../../utils/chatExportUtils';

interface Conversation {
  id: string;
  title: string;
  timestamp: string;
  messages: ChatMessage[];
}

interface AttachedStudyFile {
  name: string;
  mimeType: string;
  sizeLabel: string;
  dataUrl: string;
  isImage: boolean;
}

interface FailedPayload {
  convId: string;
  text: string;
  attachment: AttachedStudyFile | null;
  priorMessages: ChatMessage[];
  errorMsgId: string;
}

function getStarterPromptsForLevel(level: string): string[] {
  switch (normalizeAcademicLevel(level)) {
    case '8':
      return [
        'Explain Force and Liquid Pressure with examples',
        'Solve: 3(x - 2) = 2x + 5',
        'Difference between Pitch and Loudness of Sound',
      ];
    case '9':
      return [
        'Explain Newton’s Second Law of Motion',
        'Factorize x^2 - 7x + 12 step by step',
        'Difference between Speed and Velocity',
      ];
    case '10':
      return [
        'Explain Refraction and Snell’s Law (Class 10 ICSE)',
        'Find roots of 2x^2 - 5x + 2 = 0',
        'Explain Ohm’s Law and V-I graph',
      ];
    case 'jee_foundation':
      return [
        'Explain Relative Velocity for JEE Foundation',
        'Solve an Olympiad quadratic roots problem',
        'How to balance redox reactions?',
      ];
    default:
      return [
        'Derive electric field on axis of a charged ring',
        'Explain King Property in Definite Integrals',
        'Difference between Order and Molecularity in Chemistry',
      ];
  }
}

function formatBytesShort(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface NexoraChatbotProps {
  onExit?: () => void;
}

export const NexoraChatbot: React.FC<NexoraChatbotProps> = ({ onExit }) => {
  const {
    user,
    activeClass,
    selectedSubjectId,
    setActiveView,
    pendingTutorContext,
    setPendingTutorContext,
  } = useApp();

  const [tutorMode, setTutorMode] = useState<'chat' | 'diagram'>('chat');
  const [chatLevel, setChatLevel] = useState<string>(() => normalizeAcademicLevel(activeClass));
  const [chatSubject, setChatSubject] = useState<string>(() => selectedSubjectId || 'all');
  const [chatChapter, setChatChapter] = useState<string>('');
  const [contextBanner, setContextBanner] = useState<string | null>(null);

  useEffect(() => {
    setChatLevel(normalizeAcademicLevel(activeClass));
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
        title: `${levelLabel} AI Doubt Session`,
        timestamp: 'Today',
        messages: [
          {
            id: 'm-1',
            sender: 'assistant',
            content: `Hello ${user.name}! I am **NEXORA AI Tutor** (${levelLabel}).

Ask subject questions across Mathematics, Science, English, Hindi & Computer Science, upload an **Image**, **PDF**, **Word (.docx)**, or **Study Notes (.txt/.md)** for step-by-step solutions & summaries, or switch to **AI Visual Studio** to create and edit diagrams, mind maps, posters, 3D concepts & illustrations!`,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            suggestedFollowUps: getStarterPromptsForLevel(initLevel),
          },
        ],
      },
    ];
  });

  const [currentConvId, setCurrentConvId] = useState<string>(conversations[0]?.id || 'conv-1');
  const [inputText, setInputText] = useState('');
  const [selectedFile, setSelectedFile] = useState<AttachedStudyFile | null>(null);
  const [language, setLanguage] = useState<'en' | 'hi'>('en');
  const [isLoading, setIsLoading] = useState(false);
  const [thinkingElapsedMs, setThinkingElapsedMs] = useState(0);
  const [thinkingStage, setThinkingStage] = useState<ChatJobStage>('thinking');
  const [streamingPreview, setStreamingPreview] = useState('');
  const [apiError, setApiError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showMobileHistory, setShowMobileHistory] = useState(false);
  const [showDesktopHistory, setShowDesktopHistory] = useState(true);
  const [lastFailedPayload, setLastFailedPayload] = useState<FailedPayload | null>(null);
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

  // AI Image, Topic PDF & Visual Studio state (Generation + Editing)
  const [diagramPrompt, setDiagramPrompt] = useState('');
  const [visualStyleMode, setVisualStyleMode] = useState<AiVisualStyleMode>('diagram');
  const [visualAspectRatio, setVisualAspectRatio] = useState<AiAspectRatio>('16:9');
  const [visualResolution, setVisualResolution] = useState<AiResolutionPreset>('1K');
  const [visualEditPrompt, setVisualEditPrompt] = useState('');
  const [diagramLoading, setDiagramLoading] = useState(false);
  const [diagramError, setDiagramError] = useState<string | null>(null);
  const [diagramResult, setDiagramResult] = useState<AiDiagramResult | null>(null);
  const [generatedGallery, setGeneratedGallery] = useState<AiDiagramResult[]>([]);
  const [topicPdfLoading, setTopicPdfLoading] = useState(false);
  const [topicPdfError, setTopicPdfError] = useState<string | null>(null);
  const [topicPdfResult, setTopicPdfResult] = useState<{
    id: string;
    topic: string;
    markdown: string;
    model: string;
    timestamp: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const chatInputRef = useRef<HTMLInputElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const inFlightRef = useRef(false);
  const diagramInFlightRef = useRef(false);
  const topicPdfInFlightRef = useRef(false);
  const activeRunIdRef = useRef(0);
  const activeAbortRef = useRef<AbortController | null>(null);
  const activeJobIdRef = useRef<string | null>(null);
  const isMountedRef = useRef(true);
  const speechRunIdRef = useRef(0);
  const speakingContentRef = useRef<{ id: string; content: string } | null>(null);
  const lastAutoReadMsgIdRef = useRef<string | null>(null);
  const speechRecognitionRef = useRef<any>(null);

  const currentConv = conversations.find((c) => c.id === currentConvId) || conversations[0];
  const chatTheme = getChatThemeById(chatThemeId);
  const { tokens } = chatTheme;

  const stopSpeech = () => {
    speechRunIdRef.current += 1;
    speakingContentRef.current = null;
    if (isWebSpeechTtsSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser SpeechSynthesis teardown quirks
      }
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
      } catch {
        // Ignore stop errors if already ended
      }
    }
    if (isMountedRef.current) {
      setIsListening(false);
    }
  };

  const handleToggleVoiceInput = () => {
    if (isListening) {
      stopVoiceInput();
      return;
    }

    const RecognitionCtor =
      typeof window !== 'undefined'
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;

    if (!RecognitionCtor) {
      setTtsNotice('Voice input is not supported in this browser. Try Chrome or Edge.');
      return;
    }

    stopSpeech();
    setTtsNotice(null);

    try {
      const recognition = new RecognitionCtor();
      recognition.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      recognition.onstart = () => {
        if (isMountedRef.current) setIsListening(true);
      };

      recognition.onresult = (event: any) => {
        const transcript = String(event?.results?.[0]?.[0]?.transcript || '').trim();
        if (transcript && isMountedRef.current) {
          setInputText((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
          chatInputRef.current?.focus();
        }
      };

      recognition.onerror = (event: any) => {
        const errCode = String(event?.error || '');
        if (errCode !== 'aborted' && isMountedRef.current) {
          setTtsNotice(
            errCode === 'not-allowed'
              ? 'Microphone permission was denied. Allow mic access in browser settings.'
              : 'Could not capture voice clearly. Please try again.'
          );
        }
      };

      recognition.onend = () => {
        speechRecognitionRef.current = null;
        if (isMountedRef.current) setIsListening(false);
      };

      speechRecognitionRef.current = recognition;
      recognition.start();
    } catch {
      speechRecognitionRef.current = null;
      setIsListening(false);
      setTtsNotice('Unable to start microphone voice input in this browser.');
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
    } catch {
      // Ignore cancel errors before speaking
    }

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
        } catch {
          // Fallback cleanly to default voice when browser rejects custom voice object
        }
      }

      utter.onend = () => {
        if (!isMountedRef.current || speechRunIdRef.current !== runId) return;
        speakChunkAt(chunkIdx + 1);
      };

      utter.onerror = (event: SpeechSynthesisErrorEvent) => {
        if (!isMountedRef.current || speechRunIdRef.current !== runId) return;
        if (event?.error === 'canceled' || event?.error === 'interrupted') {
          return;
        }
        speakingContentRef.current = null;
        setSpeakingMessageId(null);
        setSpeechState('idle');
        if (
          event?.error === 'synthesis-failed' ||
          event?.error === 'synthesis-unavailable' ||
          event?.error === 'audio-hardware'
        ) {
          setTtsNotice('Voice playback is unavailable on this device (no system speech voice detected).');
        }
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
      if (detail?.themeId) {
        setChatThemeId(detail.themeId);
      } else {
        setChatThemeId(loadSavedChatTheme(user?.equippedRewards?.chatThemeKey));
      }
    };
    window.addEventListener(CHAT_THEME_CHANGE_EVENT, handleSyncTheme);
    return () => window.removeEventListener(CHAT_THEME_CHANGE_EVENT, handleSyncTheme);
  }, [user?.equippedRewards?.chatThemeKey]);

  useEffect(() => {
    if (!showExportMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setShowExportMenu(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowExportMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [showExportMenu]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      activeRunIdRef.current += 1;
      activeAbortRef.current?.abort();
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
    if (!isLoading) {
      setThinkingElapsedMs(0);
      return;
    }
    const startedAt = Date.now();
    setThinkingElapsedMs(0);
    const intervalId = window.setInterval(() => {
      setThinkingElapsedMs(Date.now() - startedAt);
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [isLoading]);

  useEffect(() => {
    try {
      localStorage.setItem('nexora_conversations', JSON.stringify(conversations.slice(0, 20)));
    } catch {
      // Ignore storage quota errors if files were attached
    }
  }, [conversations]);

  useEffect(() => {
    const el = messagesContainerRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
  }, [currentConv?.messages, isLoading, streamingPreview]);

  useEffect(() => {
    if (!pendingTutorContext) return;
    setTutorMode('chat');
    if (pendingTutorContext.classLevel) {
      setChatLevel(normalizeAcademicLevel(pendingTutorContext.classLevel));
    }
    if (pendingTutorContext.subjectId) {
      setChatSubject(pendingTutorContext.subjectId);
    }
    if (pendingTutorContext.chapterTitle) {
      setChatChapter(pendingTutorContext.chapterTitle);
    }
    setInputText(pendingTutorContext.prompt);
    setContextBanner(
      pendingTutorContext.chapterTitle
        ? `Context loaded from ${pendingTutorContext.chapterTitle} — press Send or edit your question`
        : 'Question context loaded — press Send or edit before asking'
    );
    setPendingTutorContext(null);
    window.setTimeout(() => {
      chatInputRef.current?.focus();
    }, 60);
  }, [pendingTutorContext, setPendingTutorContext]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isImage = file.type.startsWith('image/');
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const isDocx =
      file.type.includes('wordprocessingml') || file.name.toLowerCase().endsWith('.docx');
    const isText =
      file.type.startsWith('text/') ||
      /\.(txt|md|csv|json)$/i.test(file.name);

    if (!isImage && !isPdf && !isDocx && !isText) {
      setApiError('Supported attachments: Images (PNG/JPG/WEBP), PDF (.pdf), Word (.docx), or Notes (.txt, .md, .csv).');
      e.target.value = '';
      return;
    }

    if (file.size > 7.5 * 1024 * 1024) {
      setApiError('Please choose a file smaller than 7.5 MB for AI analysis.');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      setSelectedFile({
        name: file.name,
        mimeType: file.type || (isPdf ? 'application/pdf' : 'text/plain'),
        sizeLabel: formatBytesShort(file.size),
        dataUrl,
        isImage,
      });
      setApiError(null);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleStopThinking = () => {
    activeRunIdRef.current += 1;
    if (activeAbortRef.current) {
      activeAbortRef.current.abort();
      activeAbortRef.current = null;
    }
    const jobIdToCancel = activeJobIdRef.current;
    activeJobIdRef.current = null;
    if (jobIdToCancel) {
      void getOptionalFirebaseAuthHeaders()
        .then((headers) =>
          fetch(`/api/chat/jobs/${encodeURIComponent(jobIdToCancel)}/cancel`, {
            method: 'POST',
            headers,
            keepalive: true,
          })
        )
        .catch(() => {});
    }
    inFlightRef.current = false;
    setIsLoading(false);
    setThinkingElapsedMs(0);
    setThinkingStage('thinking');
    setStreamingPreview('');
    setApiError(null);
    setLastFailedPayload(null);
  };

  const handleNewChat = () => {
    stopSpeech();
    if (isLoading || inFlightRef.current) {
      handleStopThinking();
    }
    const levelLabel = formatAcademicLevelLabel(chatLevel);
    const newConv: Conversation = {
      id: `conv-${Date.now()}`,
      title: `${levelLabel} Discussion`,
      timestamp: 'Just now',
      messages: [
        {
          id: `m-${Date.now()}`,
          sender: 'assistant',
          content: `New **${levelLabel}** study session started! Ask any concept, solve numerical problems, or upload an image, PDF, or study notes file.`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          suggestedFollowUps: getStarterPromptsForLevel(chatLevel),
        },
      ],
    };
    setConversations((prev) => [newConv, ...prev]);
    setCurrentConvId(newConv.id);
    setApiError(null);
    setLastFailedPayload(null);
    setShowMobileHistory(false);
  };

  const handleClearCurrentChat = () => {
    stopSpeech();
    if (isLoading || inFlightRef.current) {
      handleStopThinking();
    }
    const levelLabel = formatAcademicLevelLabel(chatLevel);
    const freshAssistantMsg: ChatMessage = {
      id: `m-${Date.now()}`,
      sender: 'assistant',
      content: `Chat cleared for **${levelLabel}**. Ask your next question anytime!`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      suggestedFollowUps: getStarterPromptsForLevel(chatLevel),
    };
    setConversations((prev) =>
      prev.map((c) =>
        c.id === currentConv.id
          ? { ...c, title: `${levelLabel} Discussion`, timestamp: 'Just now', messages: [freshAssistantMsg] }
          : c
      )
    );
    setApiError(null);
    setLastFailedPayload(null);
  };

  const deleteConversation = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (currentConvId === id) {
      stopSpeech();
      if (isLoading || inFlightRef.current) {
        handleStopThinking();
      }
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

  const waitForPollOrOnline = (delayMs: number, signal: AbortSignal): Promise<void> => {
    if (signal.aborted) {
      return Promise.reject(new DOMException('Cancelled', 'AbortError'));
    }
    return new Promise<void>((resolve, reject) => {
      let settled = false;
      const cleanup = () => {
        window.clearTimeout(timer);
        window.removeEventListener('online', onOnline);
        signal.removeEventListener('abort', onAbort);
      };
      const finish = () => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve();
      };
      const onOnline = () => finish();
      const onAbort = () => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new DOMException('Cancelled', 'AbortError'));
      };
      const timer = window.setTimeout(finish, delayMs);
      window.addEventListener('online', onOnline, { once: true });
      signal.addEventListener('abort', onAbort, { once: true });
    });
  };

  const recordSafeError = (
    convId: string,
    promptText: string,
    fileToSend: AttachedStudyFile | null,
    userSafeMsg: string,
    priorMessages: ChatMessage[],
    replaceErrorId?: string
  ) => {
    const cleanMsg = containsTechnicalErrorLeak(userSafeMsg)
      ? toUserSafeChatError({ code: 'AI_GENERATION_FAILED' }).userMessage
      : userSafeMsg;
    setApiError(cleanMsg);
    const errorId = `err-${Date.now()}`;
    const errorMessage: ChatMessage = {
      id: errorId,
      sender: 'assistant',
      content: `⚠️ **AI Assistant Notice:**\n${cleanMsg}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isError: true,
    };

    setLastFailedPayload({
      convId,
      text: promptText,
      attachment: fileToSend,
      priorMessages,
      errorMsgId: errorId,
    });

    setConversations((prev) =>
      prev.map((c) => {
        if (c.id !== convId) return c;
        const filteredMsgs = replaceErrorId
          ? c.messages.filter((m) => m.id !== replaceErrorId)
          : c.messages;
        return { ...c, messages: [...filteredMsgs, errorMessage] };
      })
    );
  };

  const executeChatRequest = async (
    convId: string,
    promptText: string,
    fileToSend: AttachedStudyFile | null,
    priorMessages: ChatMessage[],
    replaceErrorId?: string,
    isRegenerate: boolean = false
  ) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    const runId = ++activeRunIdRef.current;
    const runAbortController = new AbortController();
    activeAbortRef.current = runAbortController;
    activeJobIdRef.current = null;

    setIsLoading(true);
    setThinkingElapsedMs(0);
    setThinkingStage('thinking');
    setStreamingPreview('');
    setApiError(null);
    setLastFailedPayload(null);

    const clientRequestId = createClientRequestId();
    const requestBody = JSON.stringify({
      clientRequestId,
      message: promptText,
      isRegenerate,
      image: fileToSend?.isImage ? fileToSend.dataUrl : null,
      attachment: fileToSend
        ? {
            name: fileToSend.name,
            mimeType: fileToSend.mimeType,
            dataUrl: fileToSend.dataUrl,
          }
        : null,
      language,
      context: {
        studentName: user.name,
        academicLevel: chatLevel,
        activeClass: chatLevel,
        grade: chatLevel,
        subject: chatSubject !== 'all' ? chatSubject : undefined,
        chapter: chatChapter.trim() || undefined,
        targetExam: user.targetExam,
      },
      history: priorMessages
        .filter((m) => !m.isError)
        .slice(-24)
        .map((m) => ({
          sender: m.sender,
          content: m.content,
        })),
    });

    const isRunActive = () =>
      isMountedRef.current &&
      activeRunIdRef.current === runId &&
      !runAbortController.signal.aborted;

    try {
      // 0. Fast-path real-time SSE streaming via /api/chat/stream
      let shouldFallbackToJobQueue = false;
      try {
        const authHeaders = await getOptionalFirebaseAuthHeaders();
        const streamResp = await fetch('/api/chat/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders },
          signal: runAbortController.signal,
          body: requestBody,
        });

        const contentType = streamResp.headers.get('content-type') || '';
        if (streamResp.ok && contentType.includes('text/event-stream') && streamResp.body) {
          const reader = streamResp.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          const sseState: {
            streamedReply: string;
            doneEventPayload: { reply?: string; suggestedFollowUps?: string[] } | null;
            streamErrorPayload: { message?: string; code?: string } | null;
          } = {
            streamedReply: '',
            doneEventPayload: null,
            streamErrorPayload: null,
          };

          const applySseEvents = (events: Array<{ event: string; payload: any }>) => {
            for (const { event: evtName, payload } of events) {
              if (evtName === 'stage' && payload?.stage) {
                setThinkingStage(payload.stage);
              } else if (evtName === 'chunk' && typeof payload?.partialText === 'string') {
                sseState.streamedReply = payload.partialText;
                setStreamingPreview(sseState.streamedReply);
              } else if (evtName === 'done') {
                sseState.doneEventPayload = payload;
              } else if (evtName === 'error') {
                sseState.streamErrorPayload = payload;
              }
            }
          };

          while (isRunActive()) {
            const { value, done } = await reader.read();
            if (done) {
              buffer += decoder.decode();
              const flushed = consumeSseBuffer(buffer, true);
              buffer = flushed.remainingBuffer;
              applySseEvents(flushed.events);
              break;
            }
            buffer += decoder.decode(value, { stream: true });
            const parsedChunk = consumeSseBuffer(buffer, false);
            buffer = parsedChunk.remainingBuffer;
            applySseEvents(parsedChunk.events);
          }

          if (!isRunActive()) return;

          if (sseState.streamErrorPayload) {
            recordSafeError(
              convId,
              promptText,
              fileToSend,
              sseState.streamErrorPayload.message ||
                toUserSafeChatError({ code: sseState.streamErrorPayload.code || 'AI_GENERATION_FAILED' }).userMessage,
              priorMessages,
              replaceErrorId
            );
            return;
          }

          const finalReply = String(sseState.doneEventPayload?.reply || sseState.streamedReply || '').trim();
          if (finalReply) {
            const botReply: ChatMessage = {
              id: `bot-${Date.now()}`,
              sender: 'assistant',
              content: finalReply,
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              suggestedFollowUps: sseState.doneEventPayload?.suggestedFollowUps,
            };
            setConversations((prev) =>
              prev.map((c) => {
                if (c.id !== convId) return c;
                if (replaceErrorId && isRegenerate && c.messages.some((m) => m.id === replaceErrorId)) {
                  return {
                    ...c,
                    messages: c.messages.map((m) => (m.id === replaceErrorId ? botReply : m)),
                  };
                }
                const filteredMsgs = replaceErrorId
                  ? c.messages.filter((m) => m.id !== replaceErrorId)
                  : c.messages;
                return { ...c, messages: [...filteredMsgs, botReply] };
              })
            );
            return;
          }
          shouldFallbackToJobQueue = true;
        } else if (streamResp.status >= 400 && streamResp.status < 500) {
          const parsedErr = await parseJsonResponseSafe<{ error?: string; message?: string }>(streamResp);
          const safe = toUserSafeChatError({
            code: parsedErr.data?.error,
            status: streamResp.status,
            rawMessage: parsedErr.data?.message || parsedErr.errorMessage,
          });
          recordSafeError(convId, promptText, fileToSend, safe.userMessage, priorMessages, replaceErrorId);
          return;
        } else {
          shouldFallbackToJobQueue = true;
        }
      } catch (streamErr: any) {
        if (streamErr?.name === 'AbortError' || !isRunActive()) return;
        shouldFallbackToJobQueue = true;
      }

      if (!shouldFallbackToJobQueue || !isRunActive()) return;

      // 1. Submit resilient background job fallback
      let jobId: string | null = null;
      let startFailureMessage: string | null = null;

      for (let attempt = 0; attempt < 4; attempt++) {
        if (!isRunActive()) return;

        const attemptAbort = new AbortController();
        const attemptTimer = window.setTimeout(() => attemptAbort.abort(), 15_000);
        const onRunAbort = () => attemptAbort.abort();
        runAbortController.signal.addEventListener('abort', onRunAbort, { once: true });

        try {
          const authHeaders = await getOptionalFirebaseAuthHeaders();
          const startResp = await fetch('/api/chat/jobs', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...authHeaders },
            signal: attemptAbort.signal,
            body: requestBody,
          });

          const parsed = await parseJsonResponseSafe<{
            jobId?: string;
            error?: string;
            message?: string;
          }>(startResp);

          if (startResp.status >= 502 && startResp.status <= 504 && attempt < 3) {
            // Transient proxy/startup hiccup — silently retry
            await waitForPollOrOnline(computeRetryDelayMs(attempt, 900, 4000), runAbortController.signal);
            continue;
          }

          if (!parsed.ok || !parsed.data?.jobId) {
            const safe = toUserSafeChatError({
              code: parsed.data?.error,
              status: startResp.status,
              rawMessage: parsed.data?.message || parsed.errorMessage,
            });
            startFailureMessage = safe.userMessage;
            break;
          }

          jobId = parsed.data.jobId;
          break;
        } catch {
          if (!isRunActive()) return;
          if (attempt < 3) {
            await waitForPollOrOnline(computeRetryDelayMs(attempt, 1000, 4500), runAbortController.signal);
            continue;
          }
          const safe = toUserSafeChatError({
            code: 'NETWORK_UNREACHABLE',
            isOffline: typeof navigator !== 'undefined' && !navigator.onLine,
          });
          startFailureMessage = safe.userMessage;
        } finally {
          window.clearTimeout(attemptTimer);
          runAbortController.signal.removeEventListener('abort', onRunAbort);
        }
      }

      if (!isRunActive()) return;

      if (!jobId) {
        recordSafeError(
          convId,
          promptText,
          fileToSend,
          startFailureMessage || toUserSafeChatError({ code: 'AI_GENERATION_FAILED' }).userMessage,
          priorMessages,
          replaceErrorId
        );
        return;
      }

      activeJobIdRef.current = jobId;

      // 2. Poll until completed, cancelled, or genuine unrecoverable failure.
      // Valid long-running responses (2m, 5m, 10m+) never trigger connectivity warnings or timeouts.
      let consecutivePollFailures = 0;
      const jobStartMs = Date.now();

      while (isRunActive()) {
        const pollAbort = new AbortController();
        // Per-poll socket guard (12s) prevents half-open dead Wi-Fi sockets from hanging forever
        const pollSocketTimer = window.setTimeout(() => pollAbort.abort(), 12_000);
        const onRunAbort = () => pollAbort.abort();
        runAbortController.signal.addEventListener('abort', onRunAbort, { once: true });

        try {
          const pollAuthHeaders = await getOptionalFirebaseAuthHeaders();
          const pollResp = await fetch(`/api/chat/jobs/${encodeURIComponent(jobId)}`, {
            method: 'GET',
            headers: pollAuthHeaders,
            cache: 'no-store',
            signal: pollAbort.signal,
          });

          const parsedPoll = await parseJsonResponseSafe<{
            jobId?: string;
            status?: ChatJobStatus;
            stage?: ChatJobStage;
            elapsedMs?: number;
            partialText?: string;
            reply?: string;
            suggestedFollowUps?: string[];
            userMessage?: string;
            error?: string;
            message?: string;
          }>(pollResp);

          if (!isRunActive()) return;

          if (pollResp.status === 404) {
            recordSafeError(
              convId,
              promptText,
              fileToSend,
              toUserSafeChatError({ code: 'JOB_NOT_FOUND', status: 404 }).userMessage,
              priorMessages,
              replaceErrorId
            );
            return;
          }

          if (!parsedPoll.ok || !parsedPoll.data?.status) {
            consecutivePollFailures += 1;
            if (shouldGiveUpPolling(consecutivePollFailures)) {
              recordSafeError(
                convId,
                promptText,
                fileToSend,
                toUserSafeChatError({
                  code: 'NETWORK_UNREACHABLE',
                  isOffline: typeof navigator !== 'undefined' && !navigator.onLine,
                }).userMessage,
                priorMessages,
                replaceErrorId
              );
              return;
            }
          } else {
            consecutivePollFailures = 0;
            const jobData = parsedPoll.data;

            if (jobData.status === 'cancelled') {
              return;
            }

            if (jobData.status === 'completed') {
              const finalReply = (jobData.reply || '').trim();
              if (!finalReply) {
                recordSafeError(
                  convId,
                  promptText,
                  fileToSend,
                  toUserSafeChatError({ code: 'AI_EMPTY_RESPONSE' }).userMessage,
                  priorMessages,
                  replaceErrorId
                );
                return;
              }

              const botReply: ChatMessage = {
                id: `bot-${Date.now()}`,
                sender: 'assistant',
                content: finalReply,
                timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                suggestedFollowUps: jobData.suggestedFollowUps,
              };

              setConversations((prev) =>
                prev.map((c) => {
                  if (c.id !== convId) return c;
                  if (replaceErrorId && isRegenerate && c.messages.some((m) => m.id === replaceErrorId)) {
                    return {
                      ...c,
                      messages: c.messages.map((m) => (m.id === replaceErrorId ? botReply : m)),
                    };
                  }
                  const filteredMsgs = replaceErrorId
                    ? c.messages.filter((m) => m.id !== replaceErrorId)
                    : c.messages;
                  return { ...c, messages: [...filteredMsgs, botReply] };
                })
              );
              return;
            }

            if (jobData.status === 'failed') {
              const safeMsg = jobData.userMessage
                ? containsTechnicalErrorLeak(jobData.userMessage)
                  ? toUserSafeChatError({ rawMessage: jobData.userMessage }).userMessage
                  : jobData.userMessage
                : toUserSafeChatError({ code: 'AI_GENERATION_FAILED' }).userMessage;

              recordSafeError(convId, promptText, fileToSend, safeMsg, priorMessages, replaceErrorId);
              return;
            }

            // Still processing cleanly
            if (jobData.stage) {
              setThinkingStage(jobData.stage);
            }
            if (typeof jobData.partialText === 'string' && jobData.partialText.length > 0) {
              setStreamingPreview(jobData.partialText);
            }
          }
        } catch {
          if (!isRunActive()) return;
          consecutivePollFailures += 1;
          if (shouldGiveUpPolling(consecutivePollFailures)) {
            recordSafeError(
              convId,
              promptText,
              fileToSend,
              toUserSafeChatError({
                code: 'NETWORK_UNREACHABLE',
                isOffline: typeof navigator !== 'undefined' && !navigator.onLine,
              }).userMessage,
              priorMessages,
              replaceErrorId
            );
            return;
          }
        } finally {
          window.clearTimeout(pollSocketTimer);
          runAbortController.signal.removeEventListener('abort', onRunAbort);
        }

        if (!isRunActive()) return;
        const delayMs = getPollDelayMs(Date.now() - jobStartMs, consecutivePollFailures);
        await waitForPollOrOnline(delayMs, runAbortController.signal).catch(() => {});
      }
    } catch (err: any) {
      if (!isRunActive() || err?.name === 'AbortError') {
        return;
      }
      recordSafeError(
        convId,
        promptText,
        fileToSend,
        toUserSafeChatError({
          code: 'AI_GENERATION_FAILED',
          isOffline: typeof navigator !== 'undefined' && !navigator.onLine,
        }).userMessage,
        priorMessages,
        replaceErrorId
      );
    } finally {
      if (activeRunIdRef.current === runId) {
        activeAbortRef.current = null;
        activeJobIdRef.current = null;
        inFlightRef.current = false;
        if (isMountedRef.current) {
          setIsLoading(false);
          setThinkingElapsedMs(0);
          setThinkingStage('thinking');
          setStreamingPreview('');
        }
      }
    }
  };

  const sendMessage = async (textToSend?: string) => {
    const text = (textToSend ?? inputText).trim();
    const fileToSend = textToSend && !selectedFile ? null : selectedFile;
    if ((!text && !fileToSend) || isLoading || inFlightRef.current) return;
    stopSpeech();
    stopVoiceInput();

    // Direct /imagine or /diagram slash command triggers AI Visual Studio immediately
    const imagineMatch = text.match(/^\/(?:imagine|diagram|draw|visual)\s+([\s\S]+)$/i);
    if (imagineMatch && !fileToSend) {
      const visualPromptText = imagineMatch[1].trim();
      if (!textToSend) setInputText('');
      setTutorMode('diagram');
      void handleGenerateDiagram(visualPromptText);
      return;
    }

    // Direct /pdf slash command generates a downloadable Topic Study PDF immediately
    const pdfMatch = text.match(/^\/(?:pdf|notes|study-pdf)\s+([\s\S]+)$/i);
    if (pdfMatch && !fileToSend) {
      const pdfTopicText = pdfMatch[1].trim();
      if (!textToSend) setInputText('');
      setTutorMode('diagram');
      void handleGenerateTopicPdf(pdfTopicText);
      return;
    }

    const displayContent =
      text || `Analyze attached document: ${fileToSend?.name || 'Study file'}`;
    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      content: fileToSend && !fileToSend.isImage
        ? `${displayContent}\n📎 Attached: ${fileToSend.name} (${fileToSend.sizeLabel})`
        : displayContent,
      imageUrl: fileToSend?.isImage ? fileToSend.dataUrl : undefined,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const priorMessages = currentConv.messages;
    const updatedMessages = [...priorMessages, userMessage];
    const isFirstUserMsg = !priorMessages.some((m) => m.sender === 'user');
    const newTitle = isFirstUserMsg
      ? (text || fileToSend?.name || 'Study Session').slice(0, 32)
      : currentConv.title;
    const targetConvId = currentConv.id;

    setConversations((prev) =>
      prev.map((c) =>
        c.id === targetConvId
          ? { ...c, title: newTitle, messages: updatedMessages }
          : c
      )
    );

    if (!textToSend) {
      setInputText('');
    }
    setSelectedFile(null);

    await executeChatRequest(targetConvId, displayContent, fileToSend, priorMessages);
  };

  const handleRetryFailed = async () => {
    if (!lastFailedPayload || isLoading || inFlightRef.current) return;
    await executeChatRequest(
      lastFailedPayload.convId,
      lastFailedPayload.text,
      lastFailedPayload.attachment,
      lastFailedPayload.priorMessages,
      lastFailedPayload.errorMsgId
    );
  };

  const handleRegenerateMessage = async (assistantMsgId: string) => {
    if (isLoading || inFlightRef.current) return;
    const msgIdx = currentConv.messages.findIndex((m) => m.id === assistantMsgId);
    if (msgIdx <= 0) return;

    // Find the nearest preceding user prompt
    let userMsgIndex = -1;
    for (let i = msgIdx - 1; i >= 0; i--) {
      if (currentConv.messages[i].sender === 'user') {
        userMsgIndex = i;
        break;
      }
    }
    if (userMsgIndex === -1) return;

    const userMsg = currentConv.messages[userMsgIndex];
    const priorHistory = currentConv.messages.slice(0, userMsgIndex);
    const regeneratedAttachment: AttachedStudyFile | null = userMsg.imageUrl
      ? {
          name: 'attached-question-image.png',
          mimeType: 'image/png',
          sizeLabel: 'Image',
          dataUrl: userMsg.imageUrl,
          isImage: true,
        }
      : null;

    await executeChatRequest(
      currentConv.id,
      userMsg.content,
      regeneratedAttachment,
      priorHistory,
      assistantMsgId,
      true
    );
  };

  const handleGenerateDiagram = async (
    presetTopic?: string,
    options?: { isEdit?: boolean; overrideStyle?: AiVisualStyleMode }
  ) => {
    if (diagramInFlightRef.current || diagramLoading) return;
    const isEdit = Boolean(options?.isEdit && (diagramResult?.imageUrl || diagramResult?.svgCode));
    const activeStyle = options?.overrideStyle || visualStyleMode;
    const targetTopic = (presetTopic ?? diagramPrompt).trim();
    const editText = visualEditPrompt.trim();

    if (!isEdit && !targetTopic) {
      setDiagramError('Enter a description for the diagram, mind map, poster, or illustration.');
      return;
    }
    if (isEdit && !editText) {
      setDiagramError('Describe what you want to change or add to this visual.');
      return;
    }

    diagramInFlightRef.current = true;
    setDiagramLoading(true);
    setDiagramError(null);
    if (presetTopic) setDiagramPrompt(presetTopic);
    if (options?.overrideStyle) setVisualStyleMode(options.overrideStyle);

    try {
      const authHeaders = await getOptionalFirebaseAuthHeaders();
      const resp = await fetch('/api/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          prompt: targetTopic || diagramResult?.prompt || diagramResult?.title || 'Visual study illustration',
          styleMode: activeStyle,
          aspectRatio: visualAspectRatio,
          resolution: visualResolution,
          subject: chatSubject !== 'all' ? chatSubject : 'Science & General Studies',
          classLevel: chatLevel,
          language,
          ...(isEdit && (diagramResult?.imageUrl || diagramResult?.svgCode)
            ? {
                sourceImage: diagramResult.imageUrl,
                sourceSvg: diagramResult.svgCode,
                editInstruction: editText,
              }
            : {}),
        }),
      });

      const parsed = await parseJsonResponseSafe<AiDiagramResult & { error?: string; message?: string }>(resp);
      if (!parsed.ok || (!parsed.data?.svgCode && !parsed.data?.imageUrl)) {
        const safeErr = toUserSafeChatError({
          code: parsed.data?.error || 'AI_GENERATION_FAILED',
          status: resp.status,
          rawMessage: parsed.data?.message || parsed.errorMessage,
        });
        setDiagramError(safeErr.userMessage);
        return;
      }

      const cleanSvg = parsed.data.svgCode ? sanitizeSvgForAspectRatio(parsed.data.svgCode, visualAspectRatio) : undefined;

      const nextVisual: AiDiagramResult = {
        id: parsed.data.id || `vis_${Date.now()}`,
        title: parsed.data.title || targetTopic || 'Generated Visual',
        summary: parsed.data.summary || '',
        caption: parsed.data.caption || '',
        svgCode: cleanSvg,
        imageUrl: parsed.data.imageUrl,
        styleMode: parsed.data.styleMode || activeStyle,
        aspectRatio: parsed.data.aspectRatio || visualAspectRatio,
        resolution: parsed.data.resolution || visualResolution,
        prompt: targetTopic || diagramResult?.prompt || '',
        isEdited: Boolean(parsed.data.isEdited || isEdit),
        timestamp: parsed.data.timestamp || new Date().toISOString(),
      };

      setDiagramResult(nextVisual);
      setGeneratedGallery((prev) => [nextVisual, ...prev].slice(0, 12));
      if (isEdit) {
        setVisualEditPrompt('');
      }
    } catch {
      setDiagramError(
        toUserSafeChatError({
          code: 'NETWORK_UNREACHABLE',
          isOffline: typeof navigator !== 'undefined' && !navigator.onLine,
        }).userMessage
      );
    } finally {
      diagramInFlightRef.current = false;
      setDiagramLoading(false);
    }
  };

  const handleDownloadDiagramSvg = () => {
    if (!diagramResult?.svgCode) return;
    const blob = new Blob([diagramResult.svgCode], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${diagramResult.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'visual'}.svg`;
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
            a.download = `${diagramResult.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'visual'}-${diagramResult.resolution || visualResolution}.png`;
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
      if (isMountedRef.current) {
        setExportFeedback((prev) => (prev === message ? null : prev));
      }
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

  const handleGenerateTopicPdf = async (presetTopic?: string) => {
    if (topicPdfInFlightRef.current || topicPdfLoading) return;
    const targetTopic = (presetTopic ?? diagramPrompt).trim();
    if (!targetTopic) {
      setTopicPdfError('Enter any topic above to create a downloadable Study PDF.');
      return;
    }

    topicPdfInFlightRef.current = true;
    setTopicPdfLoading(true);
    setTopicPdfError(null);
    if (presetTopic) setDiagramPrompt(presetTopic);

    const activeSubjectObj = SUBJECTS.find((s) => s.id === chatSubject);
    const subjectLabel = activeSubjectObj ? activeSubjectObj.name : 'All Subjects';
    const levelLabel = formatAcademicLevelLabel(chatLevel);

    try {
      const authHeaders = await getOptionalFirebaseAuthHeaders();
      const resp = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          message: buildTopicStudyPdfPrompt({
            topic: targetTopic,
            academicLevelLabel: levelLabel,
            subjectLabel,
            language,
          }),
          history: [],
          language,
          context: {
            academicLevel: chatLevel,
            subject: chatSubject !== 'all' ? chatSubject : undefined,
            chapter: chatChapter || undefined,
          },
        }),
      });

      const parsed = await parseJsonResponseSafe<{
        reply?: string;
        model?: string;
        error?: string;
        message?: string;
      }>(resp);

      if (!resp.ok || !parsed.ok || !parsed.data?.reply?.trim()) {
        const safeErr = toUserSafeChatError({
          code: parsed.data?.error || 'AI_GENERATION_FAILED',
          status: resp.status,
          rawMessage: parsed.data?.message || parsed.errorMessage,
        });
        setTopicPdfError(safeErr.userMessage);
        return;
      }

      setTopicPdfResult({
        id: `tpdf_${Date.now()}`,
        topic: targetTopic,
        markdown: parsed.data.reply.trim(),
        model: parsed.data.model || 'gpt-4.1-mini',
        timestamp: new Date().toISOString(),
      });
    } catch {
      setTopicPdfError(
        toUserSafeChatError({
          code: 'NETWORK_UNREACHABLE',
          isOffline: typeof navigator !== 'undefined' && !navigator.onLine,
        }).userMessage
      );
    } finally {
      topicPdfInFlightRef.current = false;
      if (isMountedRef.current) {
        setTopicPdfLoading(false);
      }
    }
  };

  const handleGenerateTopicPdfAndImage = (presetTopic?: string) => {
    const targetTopic = (presetTopic ?? diagramPrompt).trim();
    if (!targetTopic) {
      setDiagramError('Enter any topic to generate a PDF and image.');
      return;
    }
    void handleGenerateTopicPdf(targetTopic);
    void handleGenerateDiagram(targetTopic);
  };

  const handleDownloadTopicPdf = () => {
    if (!topicPdfResult) return;
    const activeSubjectObj = SUBJECTS.find((s) => s.id === chatSubject);
    const subjectLabel = activeSubjectObj ? activeSubjectObj.name : 'All Subjects';
    const levelLabel = formatAcademicLevelLabel(chatLevel);
    const blob = buildMultiPageStudyPdfBlob({
      title: topicPdfResult.topic,
      subtitle: `${levelLabel} | ${subjectLabel} | AI-Synthesized Study Guide`,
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
    (c) =>
      c.classLevel === chatLevel &&
      (chatSubject === 'all' || c.subjectId === chatSubject)
  );

  const handleBackExit = () => {
    if (onExit) {
      onExit();
    } else {
      setActiveView('dashboard');
    }
  };

  return (
    <div
      data-chat-theme={chatTheme.id}
      className={`h-full w-full flex flex-col md:flex-row overflow-hidden relative transition-colors duration-200 ${tokens.shellBg}`}
    >
      {/* Mobile History Drawer Overlay */}
      {showMobileHistory && (
        <div
          onClick={() => setShowMobileHistory(false)}
          className="fixed inset-0 bg-slate-900/50 z-30 md:hidden"
        />
      )}

      {/* 1. Conversations Sidebar */}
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
            <span>New Chat Session</span>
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
            Previous Conversations
          </p>
          {conversations.map((c) => (
            <div
              key={c.id}
              onClick={() => {
                if (c.id !== currentConvId) {
                  stopSpeech();
                }
                setCurrentConvId(c.id);
                setTutorMode('chat');
                setApiError(null);
                setLastFailedPayload(null);
                setShowMobileHistory(false);
              }}
              className={`group flex items-center justify-between p-2.5 rounded-xl text-xs font-semibold cursor-pointer transition-all ${
                currentConvId === c.id ? tokens.sidebarItemActive : tokens.sidebarItemInactive
              }`}
            >
              <span className="truncate flex-1">{c.title}</span>
              <button
                type="button"
                onClick={(e) => deleteConversation(c.id, e)}
                aria-label="Delete conversation"
                className="opacity-70 md:opacity-0 group-hover:opacity-100 p-1 hover:text-red-500 rounded transition-opacity cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>

        {/* Language switch footer */}
        <div
          className={`pt-3 border-t flex items-center justify-between px-2 text-xs ${tokens.sidebarBorder}`}
        >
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

      {/* 2. Main Chat & Visual Diagram Panel */}
      <div className={`flex-1 flex flex-col h-full min-h-0 min-w-0 transition-colors duration-200 ${tokens.threadBg}`}>
        {/* Chat Header */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 px-3 sm:px-5 py-3 border-b shrink-0 relative z-20 transition-colors duration-200 ${tokens.headerBg} ${tokens.headerBorder}`}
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
              title="Toggle chat history sidebar"
              className={`hidden md:inline-flex p-2 rounded-xl shrink-0 cursor-pointer ${tokens.headerButton}`}
            >
              <PanelLeft className="w-4 h-4" />
            </button>

            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shadow-md shrink-0 ${tokens.assistantAvatar}`}
            >
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className={`font-bold text-sm truncate ${tokens.headerTitle}`}>
                NEXORA AI Tutor
              </h3>
              <p className={`text-[11px] truncate max-w-[180px] sm:max-w-none ${tokens.headerSubtitle}`}>
                {formatAcademicLevelLabel(chatLevel)} • AI Doubt Solver &amp; Visual Studio
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 max-w-full">
            {/* Mode Switcher */}
            <div
              role="tablist"
              aria-label="AI Tutor Mode"
              className={`inline-flex p-1 rounded-xl ${tokens.tabStripBg}`}
            >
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
                <span className="sm:hidden">Tutor</span>
                <span className="hidden sm:inline">AI Tutor Chat</span>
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
                <span className="sm:hidden">Studio</span>
                <span className="hidden sm:inline">PDF &amp; Visual Studio</span>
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
                    title="Stop voice playback"
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer bg-rose-600/90 hover:bg-rose-600 text-white`}
                  >
                    <Volume2 className="w-3.5 h-3.5 animate-pulse" />
                    <span>{speechState === 'paused' ? 'Paused' : 'Reading'}</span>
                    <Square className="w-3 h-3 fill-current" />
                  </button>
                )}
                <button
                  type="button"
                  disabled={!ttsSupported}
                  onClick={() => {
                    const next = !autoReadEnabled;
                    if (next && currentConv?.messages?.length) {
                      lastAutoReadMsgIdRef.current =
                        currentConv.messages[currentConv.messages.length - 1]?.id || null;
                    }
                    setAutoReadEnabled(next);
                    if (!next && speakingMessageId !== null) {
                      stopSpeech();
                    }
                  }}
                  aria-pressed={autoReadEnabled}
                  aria-label="Toggle auto-read AI explanations"
                  data-testid="chatbot-autoread-toggle"
                  title={
                    ttsSupported
                      ? autoReadEnabled
                        ? 'Auto-Read ON: AI answers are read aloud automatically'
                        : 'Auto-Read OFF: Click to automatically read new AI answers aloud'
                      : 'Text-to-speech is not supported in this browser'
                  }
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 ${
                    autoReadEnabled ? tokens.accentSoftBox : tokens.headerButton
                  }`}
                >
                  {autoReadEnabled ? (
                    <Volume2 className="w-3.5 h-3.5" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden lg:inline">
                    {autoReadEnabled ? 'Auto-Read On' : 'Auto-Read'}
                  </span>
                </button>
                <div className="relative shrink-0" ref={exportMenuRef}>
                  <button
                    type="button"
                    onClick={() => setShowExportMenu((prev) => !prev)}
                    aria-label="Export conversation study notes"
                    aria-expanded={showExportMenu}
                    aria-haspopup="menu"
                    data-testid="chatbot-export-btn"
                    title="Export conversation history as Markdown or PDF"
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      exportFeedback ? tokens.accentSoftBox : tokens.headerButton
                    }`}
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">
                      {exportFeedback || 'Export Notes'}
                    </span>
                    <ChevronDown className="w-3 h-3 opacity-75" />
                  </button>

                  {showExportMenu && (
                    <div
                      role="menu"
                      data-testid="chatbot-export-menu"
                      aria-label="Export conversation format"
                      className={`absolute right-0 mt-1.5 z-50 w-60 rounded-2xl border shadow-2xl p-1.5 space-y-1 ${tokens.cardSurface} ${tokens.cardBorder}`}
                    >
                      <button
                        type="button"
                        role="menuitem"
                        data-testid="chatbot-export-md-btn"
                        onClick={handleExportConversationMarkdown}
                        className={`w-full text-left px-3 py-2 rounded-xl text-xs transition-colors flex items-start gap-2.5 cursor-pointer ${tokens.headerButton}`}
                      >
                        <FileText className="w-4 h-4 shrink-0 mt-0.5 text-indigo-500" />
                        <div className="min-w-0">
                          <div className="font-bold">Export Markdown (.md)</div>
                          <div className={`text-[10px] ${tokens.metaText}`}>
                            Full Q&amp;A + LaTeX study notes
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        data-testid="chatbot-export-pdf-btn"
                        onClick={handleExportConversationPdf}
                        className={`w-full text-left px-3 py-2 rounded-xl text-xs transition-colors flex items-start gap-2.5 cursor-pointer ${tokens.headerButton}`}
                      >
                        <FileDown className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
                        <div className="min-w-0">
                          <div className="font-bold">Export Study PDF (.pdf)</div>
                          <div className={`text-[10px] ${tokens.metaText}`}>
                            Multi-page printable study pack
                          </div>
                        </div>
                      </button>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleClearCurrentChat}
                  title="Clear current chat"
                  aria-label="Clear current chat"
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${tokens.headerButton}`}
                >
                  <Eraser className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Clear</span>
                </button>
                <button
                  type="button"
                  onClick={handleNewChat}
                  aria-label="New Chat"
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${tokens.accentSoftBox}`}
                  title="New Chat"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">New Chat</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Adaptive Context Bar */}
        <div
          className={`px-3 sm:px-5 py-2.5 border-b flex flex-wrap items-center gap-2 text-xs shrink-0 transition-colors duration-200 ${tokens.contextBarBg} ${tokens.contextBarBorder}`}
        >
          <select
            aria-label="Select class or track for AI Tutor"
            value={chatLevel}
            onChange={(e) => {
              setChatLevel(e.target.value);
              setChatChapter('');
            }}
            className={`px-2.5 py-1.5 rounded-lg font-bold outline-none ${tokens.contextSelect}`}
          >
            <option value="8">Class 8 (ICSE)</option>
            <option value="9">Class 9 (ICSE)</option>
            <option value="10">Class 10 (ICSE)</option>
            <option value="jee_foundation">JEE Foundation</option>
            <option value="jee_prep">JEE Preparation</option>
          </select>

          <select
            aria-label="Select subject for AI Tutor"
            value={chatSubject}
            onChange={(e) => {
              setChatSubject(e.target.value);
              setChatChapter('');
            }}
            className={`px-2.5 py-1.5 rounded-lg font-bold outline-none ${tokens.contextSelect}`}
          >
            <option value="all">All Subjects</option>
            {SUBJECTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Select chapter for AI Tutor"
            value={chatChapter}
            onChange={(e) => setChatChapter(e.target.value)}
            className={`flex-1 min-w-[160px] max-w-sm px-2.5 py-1.5 rounded-lg font-semibold outline-none ${tokens.contextSelect}`}
          >
            <option value="">All Chapters (General)</option>
            {availableChapters.map((c) => (
              <option key={c.id} value={c.title}>
                {c.title}
              </option>
            ))}
          </select>
        </div>

        {/* AI IMAGE & VISUAL STUDIO TAB */}
        {tutorMode === 'diagram' ? (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="max-w-4xl mx-auto space-y-5">
              <div
                className={`p-5 sm:p-6 rounded-3xl border space-y-4 ${tokens.cardSurface} ${tokens.cardBorder}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className={`text-base sm:text-lg font-extrabold ${tokens.headerTitle}`}>
                        AI Study PDF &amp; Diagram Studio
                      </h2>
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${tokens.accentSoftBox}`}>
                        Topic PDF + Labeled STEM Vector Diagrams
                      </span>
                    </div>
                    <p className={`text-xs mt-1 ${tokens.headerSubtitle}`}>
                      Generate a complete downloadable Study PDF or crisp labeled STEM vector diagram/mind map for any topic. Need photorealistic, cinematic, 3D, or anime AI raster art? Use Image Studio.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveView('imagestudio')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 cursor-pointer ${tokens.headerButton}`}
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Open Photorealistic Image Studio</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* 8 Visual Style Modes */}
                <div className="space-y-1.5">
                  <span className={`text-[11px] font-bold uppercase tracking-wider ${tokens.metaText}`}>
                    Visual Category
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {VISUAL_STYLE_OPTIONS.map((opt) => {
                      const active = visualStyleMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setVisualStyleMode(opt.id)}
                          className={`px-3 py-2 rounded-xl text-left text-xs transition-all cursor-pointer border ${
                            active
                              ? `${tokens.sendButton} border-transparent shadow-sm`
                              : `${tokens.contextSelect} hover:opacity-90`
                          }`}
                        >
                          <div className="font-bold truncate">{opt.label}</div>
                          <div className={`text-[10px] truncate ${active ? 'opacity-85' : tokens.metaText}`}>
                            {opt.shortDesc}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Prompt Input + Topic PDF + Image Actions */}
                <div className="space-y-2.5">
                  <div className="flex flex-col lg:flex-row gap-2">
                    <input
                      type="text"
                      data-testid="studio-topic-input"
                      aria-label="Enter any topic to make a PDF or image"
                      value={diagramPrompt}
                      onChange={(e) => setDiagramPrompt(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleGenerateDiagram();
                        }
                      }}
                      placeholder="Enter any topic (e.g. Solar System, Photosynthesis, Ohm's Law, French Revolution)..."
                      className={`flex-1 px-4 py-2.5 rounded-xl text-xs sm:text-sm outline-none ${tokens.contextSelect}`}
                    />
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        data-testid="studio-generate-image-btn"
                        disabled={diagramLoading}
                        onClick={() => handleGenerateDiagram()}
                        className={`px-4 py-2.5 rounded-xl text-xs font-bold shadow-md flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${tokens.sendButton}`}
                      >
                        <ImageIcon className={`w-4 h-4 ${diagramLoading ? 'animate-pulse' : ''}`} />
                        <span>{diagramLoading ? 'Making Image...' : 'Make Image'}</span>
                      </button>
                      <button
                        type="button"
                        data-testid="studio-make-pdf-btn"
                        disabled={topicPdfLoading}
                        onClick={() => handleGenerateTopicPdf()}
                        className={`px-4 py-2.5 rounded-xl text-xs font-bold shadow-md flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${tokens.primaryBadgeBtn}`}
                      >
                        <FileDown className={`w-4 h-4 ${topicPdfLoading ? 'animate-bounce' : ''}`} />
                        <span>{topicPdfLoading ? 'Making PDF...' : 'Make Topic PDF'}</span>
                      </button>
                      <button
                        type="button"
                        data-testid="studio-make-both-btn"
                        disabled={diagramLoading || topicPdfLoading}
                        onClick={() => handleGenerateTopicPdfAndImage()}
                        className={`px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${tokens.accentSoftBox}`}
                      >
                        <Wand2 className="w-3.5 h-3.5" />
                        <span>Make Both</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Select image aspect ratio"
                      value={visualAspectRatio}
                      onChange={(e) => setVisualAspectRatio(e.target.value as AiAspectRatio)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold outline-none ${tokens.contextSelect}`}
                    >
                      {(Object.keys(ASPECT_RATIO_DIMENSIONS) as AiAspectRatio[]).map((ratio) => (
                        <option key={ratio} value={ratio}>
                          Ratio: {ASPECT_RATIO_DIMENSIONS[ratio].label}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Select export PNG resolution"
                      value={visualResolution}
                      onChange={(e) => setVisualResolution(e.target.value as AiResolutionPreset)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold outline-none ${tokens.contextSelect}`}
                    >
                      <option value="1K">Export: 1K High-DPI PNG (from SVG)</option>
                      <option value="2K">Export: 2K High-DPI PNG (from SVG)</option>
                    </select>
                  </div>
                </div>

                {/* Preset Ideas */}
                <div className="flex flex-wrap gap-2">
                  {[
                    { label: 'Ray Diagram: Convex Lens Focus', style: 'diagram' as AiVisualStyleMode },
                    { label: 'Mind Map: Periodic Table Trends', style: 'mind_map' as AiVisualStyleMode },
                    { label: 'Poster: Water Conservation Cycle', style: 'poster' as AiVisualStyleMode },
                    { label: '3D Concept: DNA Double Helix', style: 'concept_3d' as AiVisualStyleMode },
                    { label: 'Chart: Electromagnetic Spectrum Wavelengths', style: 'chart' as AiVisualStyleMode },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      disabled={diagramLoading}
                      onClick={() => handleGenerateDiagram(preset.label, { overrideStyle: preset.style })}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${tokens.followUpChip}`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                {(diagramError || topicPdfError) && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-200 flex items-center gap-2"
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
                      <div className="flex items-center gap-2">
                        <h3 className={`font-extrabold text-base ${tokens.headerTitle}`}>
                          Study PDF: {topicPdfResult.topic}
                        </h3>
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${tokens.accentSoftBox}`}>
                          Ready to Download
                        </span>
                      </div>
                      <p className={`text-xs mt-0.5 ${tokens.headerSubtitle}`}>
                        Structured concept breakdown, key formulas, examples &amp; revision Q&amp;A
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
                        <span>Download PDF (.pdf)</span>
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
                      {!diagramResult && (
                        <button
                          type="button"
                          disabled={diagramLoading}
                          onClick={() => handleGenerateDiagram(topicPdfResult.topic)}
                          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50 ${tokens.accentSoftBox}`}
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>Make Image Too</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <div
                    className={`p-4 rounded-2xl border max-h-[380px] overflow-y-auto text-xs sm:text-sm ${tokens.assistantBubble}`}
                  >
                    <MathRenderer
                      content={topicPdfResult.markdown}
                      isDarkSurface={chatTheme.isDarkSurface}
                    />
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
                      <div className="flex items-center gap-2">
                        <h3 className={`font-extrabold text-base ${tokens.headerTitle}`}>
                          {diagramResult.title}
                        </h3>
                        {diagramResult.isEdited && (
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${tokens.accentSoftBox}`}>
                            Modified
                          </span>
                        )}
                      </div>
                      <p className={`text-xs mt-0.5 ${tokens.headerSubtitle}`}>
                        {diagramResult.summary}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={diagramLoading}
                        onClick={() => handleGenerateDiagram(diagramResult.prompt || diagramResult.title)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50 ${tokens.headerButton}`}
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${diagramLoading ? 'animate-spin' : ''}`} />
                        <span>Generate Another</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadDiagramPng}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${tokens.primaryBadgeBtn}`}
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Export {diagramResult.resolution || visualResolution} PNG</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadDiagramSvg}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${tokens.headerButton}`}
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>SVG</span>
                      </button>
                    </div>
                  </div>

                  {diagramResult.imageUrl ? (
                    <div
                      data-testid="diagram-image-preview"
                      className="w-full rounded-2xl overflow-hidden border border-slate-800 bg-slate-950 flex items-center justify-center p-2"
                    >
                      <img
                        src={diagramResult.imageUrl}
                        alt={diagramResult.title}
                        className="max-w-full max-h-[70vh] object-contain rounded-xl"
                      />
                    </div>
                  ) : diagramResult.svgCode ? (
                    <div
                      data-testid="diagram-svg-preview"
                      className="w-full rounded-2xl overflow-hidden border border-slate-800 bg-slate-950"
                      dangerouslySetInnerHTML={{ __html: diagramResult.svgCode }}
                    />
                  ) : null}

                  {diagramResult.caption && (
                    <p className={`text-xs font-mono font-semibold text-center ${tokens.accentText}`}>
                      {diagramResult.caption}
                    </p>
                  )}

                  {/* Modify / Edit Generated Visual */}
                  <div className={`pt-3 border-t space-y-2 ${tokens.composerBarBorder}`}>
                    <label
                      htmlFor="visual-modify-input"
                      className={`block text-[11px] font-bold uppercase tracking-wider ${tokens.metaText}`}
                    >
                      Modify or Refine This Visual
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        id="visual-modify-input"
                        type="text"
                        value={visualEditPrompt}
                        onChange={(e) => setVisualEditPrompt(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleGenerateDiagram(undefined, { isEdit: true });
                          }
                        }}
                        placeholder="e.g. Add Hindi labels, change color palette to emerald, or zoom in on the core mechanism..."
                        className={`flex-1 px-3.5 py-2 rounded-xl text-xs outline-none ${tokens.contextSelect}`}
                      />
                      <button
                        type="button"
                        disabled={diagramLoading || !visualEditPrompt.trim()}
                        onClick={() => handleGenerateDiagram(undefined, { isEdit: true })}
                        className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50 ${tokens.sendButton}`}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{diagramLoading ? 'Applying Edit...' : 'Apply Modification'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Session Generated Visuals History */}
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
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          diagramResult?.id === item.id
                            ? `${tokens.accentSoftBox} border-indigo-500`
                            : `${tokens.contextSelect}`
                        }`}
                      >
                        <p className="text-[11px] font-bold truncate">{item.title}</p>
                        <p className={`text-[10px] truncate ${tokens.metaText}`}>
                          {item.styleMode || 'diagram'} • {item.aspectRatio || '16:9'}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* API Error Banner */}
            {apiError && (
              <div
                className={`mx-4 sm:mx-6 mt-3 p-3.5 rounded-2xl border flex items-start justify-between gap-3 text-xs shrink-0 ${tokens.errorBubble}`}
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">AI Assistant Notice</p>
                    <p className="mt-0.5 leading-relaxed">{apiError}</p>
                  </div>
                </div>
                {lastFailedPayload && (
                  <button
                    type="button"
                    onClick={handleRetryFailed}
                    disabled={isLoading}
                    className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] flex items-center gap-1.5 shrink-0 disabled:opacity-50 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Retry</span>
                  </button>
                )}
              </div>
            )}

            {/* Text-to-Speech Browser Capability Notice */}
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
                <button
                  type="button"
                  onClick={() => setTtsNotice(null)}
                  aria-label="Dismiss voice notice"
                  className="p-1 rounded-lg hover:bg-black/10 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Messages Stream */}
            <div
              ref={messagesContainerRef}
              className="flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-6 space-y-6"
            >
              {currentConv.messages.map((msg) => {
                const isUser = msg.sender === 'user';

                return (
                  <div
                    key={msg.id}
                    className={`flex gap-3 max-w-3xl min-w-0 ${isUser ? 'ml-auto flex-row-reverse' : 'mr-auto'}`}
                  >
                    {!isUser && (
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-sm mt-1 ${tokens.assistantAvatar}`}
                      >
                        <Sparkles className="w-4 h-4" />
                      </div>
                    )}

                    <div className={`space-y-2 min-w-0 max-w-full ${isUser ? 'items-end' : 'items-start'}`}>
                      {msg.imageUrl && (
                        <div className={`overflow-hidden rounded-2xl border max-w-xs shadow-md ${tokens.cardBorder}`}>
                          <img src={msg.imageUrl} alt="Uploaded question" className="w-full object-cover" />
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

                        {msg.isError && lastFailedPayload?.errorMsgId === msg.id && (
                          <button
                            type="button"
                            onClick={handleRetryFailed}
                            disabled={isLoading}
                            className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Retry Question</span>
                          </button>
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
                            {speakingMessageId === msg.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleToggleMessageSpeech(msg.id, msg.content)}
                                  aria-label={speechState === 'paused' ? 'Resume reading' : 'Pause reading'}
                                  data-testid={`chatbot-tts-pause-${msg.id}`}
                                  title={speechState === 'paused' ? 'Resume reading' : 'Pause reading'}
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-bold transition-colors cursor-pointer ${tokens.accentSoftBox}`}
                                >
                                  {speechState === 'paused' ? (
                                    <Play className="w-3 h-3" />
                                  ) : (
                                    <Pause className="w-3 h-3" />
                                  )}
                                  <span>{speechState === 'paused' ? 'Resume' : 'Pause'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={stopSpeech}
                                  aria-label="Stop reading"
                                  data-testid={`chatbot-tts-stop-${msg.id}`}
                                  title="Stop reading"
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-bold transition-colors cursor-pointer bg-rose-500/15 text-rose-600 hover:bg-rose-500/25"
                                >
                                  <Square className="w-2.5 h-2.5 fill-current" />
                                  <span>Stop</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={handleCycleSpeechRate}
                                  aria-label={`Change reading speed (${speechRate}x)`}
                                  data-testid={`chatbot-tts-rate-${msg.id}`}
                                  title="Cycle voice speed"
                                  className={`px-1.5 py-0.5 rounded-md font-bold transition-colors cursor-pointer ${tokens.copyButton}`}
                                >
                                  {speechRate}x
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={!ttsSupported}
                                onClick={() => handleToggleMessageSpeech(msg.id, msg.content)}
                                aria-label="Listen to explanation"
                                data-testid={`chatbot-tts-btn-${msg.id}`}
                                title={
                                  ttsSupported
                                    ? 'Listen to this explanation using Text-to-Speech'
                                    : 'Text-to-speech is not supported in this browser'
                                }
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-bold transition-colors cursor-pointer disabled:opacity-40 ${tokens.copyButton}`}
                              >
                                <Volume2 className="w-3 h-3" />
                                <span>Listen</span>
                              </button>
                            )}
                            {msg.id !== 'm-1' && currentConv.messages.some((m) => m.sender === 'user') && (
                              <button
                                type="button"
                                disabled={isLoading}
                                onClick={() => handleRegenerateMessage(msg.id)}
                                aria-label="Regenerate response"
                                title="Regenerate answer"
                                className={`p-0.5 rounded transition-colors cursor-pointer disabled:opacity-40 ${tokens.copyButton}`}
                              >
                                <RotateCcw className="w-3 h-3" />
                              </button>
                            )}
                            <button
                              type="button"
                              data-testid="chatbot-visualize-btn"
                              disabled={diagramLoading}
                              onClick={() => {
                                const plain = msg.content.replace(/[*#$`]/g, '').slice(0, 140).trim();
                                stopSpeech();
                                setTutorMode('diagram');
                                void handleGenerateDiagram(`Clear labeled STEM diagram illustrating: ${plain}`);
                              }}
                              title="Create visual diagram from this answer"
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-bold transition-colors cursor-pointer disabled:opacity-40 ${tokens.accentSoftBox}`}
                            >
                              <Shapes className="w-3 h-3" />
                              <span>Visualize Concept</span>
                            </button>
                            <button
                              type="button"
                              data-testid={`chatbot-msg-pdf-btn-${msg.id}`}
                              onClick={() => handleExportSingleMessagePdf(msg)}
                              aria-label="Save answer as PDF"
                              title="Download this explanation as a study PDF"
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-bold transition-colors cursor-pointer ${tokens.copyButton}`}
                            >
                              <FileDown className="w-3 h-3" />
                              <span>Save PDF</span>
                            </button>
                          </>
                        )}
                      </div>

                      {!isUser && msg.suggestedFollowUps && msg.suggestedFollowUps.length > 0 && (
                        <div className="pt-2 flex flex-wrap gap-2">
                          {msg.suggestedFollowUps.map((sug, sIdx) => (
                            <button
                              key={sIdx}
                              type="button"
                              disabled={isLoading}
                              onClick={() => sendMessage(sug)}
                              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors text-left disabled:opacity-50 cursor-pointer ${tokens.followUpChip}`}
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
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-1 ${tokens.assistantAvatar}`}
                  >
                    <Sparkles className="w-4 h-4 animate-spin" />
                  </div>
                  <div
                    className={`p-4 sm:p-5 rounded-2xl text-xs sm:text-sm space-y-3 min-w-0 max-w-full ${tokens.loadingCard}`}
                  >
                    {streamingPreview && (
                      <div className="leading-relaxed break-words overflow-x-auto">
                        <MathRenderer
                          content={streamingPreview}
                          isDarkSurface={chatTheme.isDarkSurface}
                        />
                      </div>
                    )}
                    <div className={`flex flex-wrap items-center gap-2 text-xs ${tokens.metaText}`}>
                      <span>{getThinkingStageLabel(thinkingElapsedMs, thinkingStage, Boolean(streamingPreview))}</span>
                      {thinkingElapsedMs >= 5000 && (
                        <span className="font-mono text-[11px]">
                          ({formatElapsedThinkingTime(thinkingElapsedMs)})
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <div />
            </div>

            {/* Attachment Preview */}
            {selectedFile && (
              <div
                className={`px-4 sm:px-6 py-2.5 border-t flex flex-wrap items-center justify-between gap-2 shrink-0 ${tokens.contextBarBg} ${tokens.composerBarBorder}`}
              >
                <div className="flex items-center gap-3">
                  {selectedFile.isImage ? (
                    <img src={selectedFile.dataUrl} alt="Attachment" className="w-11 h-11 rounded-lg object-cover border" />
                  ) : (
                    <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${tokens.accentSoftBox}`}>
                      <FileText className="w-5 h-5" />
                    </div>
                  )}
                  <div className="text-xs">
                    <p className={`font-bold truncate max-w-[220px] sm:max-w-sm ${tokens.headerTitle}`}>
                      {selectedFile.name}
                    </p>
                    <p className={tokens.metaText}>
                      {selectedFile.sizeLabel} • Ready for AI summarization &amp; solving
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => sendMessage('Summarize this document into crisp bullet notes & key formulas.')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-50 ${tokens.primaryBadgeBtn}`}
                  >
                    Summarize into Notes
                  </button>
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => sendMessage('Create a slide-by-slide study deck outline from this file.')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-50 ${tokens.sendButton}`}
                  >
                    Study Slides
                  </button>
                  <button
                    type="button"
                    aria-label="Remove attachment"
                    onClick={() => setSelectedFile(null)}
                    className={`p-1 rounded-lg cursor-pointer ${tokens.composerIconBtn}`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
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

            {/* Input Bar */}
            <div
              className={`p-3 sm:p-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t shrink-0 transition-colors duration-200 ${tokens.composerBarBg} ${tokens.composerBarBorder}`}
            >
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!isLoading && !inFlightRef.current) {
                    setContextBanner(null);
                    void sendMessage();
                  }
                }}
                className={`flex items-center gap-2 rounded-2xl p-2 shadow-inner transition-colors duration-200 ${tokens.composerBox}`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,application/pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.txt,.md,.csv"
                  aria-label="Attach image, PDF, Word document, or study notes"
                  className="hidden"
                  onChange={handleFileUpload}
                />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Upload image, PDF, DOCX, or TXT study notes"
                  aria-label="Attach image, PDF, Word document, or study notes"
                  className={`p-2 rounded-xl transition-colors cursor-pointer ${tokens.composerIconBtn}`}
                >
                  <Paperclip className="w-5 h-5" />
                </button>

                <input
                  ref={chatInputRef}
                  type="text"
                  data-testid="chatbot-prompt-input"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder={
                    isListening
                      ? 'Listening... speak your study question'
                      : 'Ask any question across all subjects or attach Image, PDF, DOCX, Notes... (Enter to send)'
                  }
                  className={`flex-1 bg-transparent text-xs sm:text-sm outline-none px-2 font-medium ${tokens.composerInput}`}
                />

                <button
                  type="button"
                  data-testid="chatbot-voice-input-btn"
                  onClick={handleToggleVoiceInput}
                  disabled={isLoading}
                  title={
                    !voiceInputSupported
                      ? 'Voice input unavailable in this browser'
                      : isListening
                      ? 'Stop voice recording'
                      : 'Speak your question using voice input'
                  }
                  aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
                  className={`p-2 rounded-xl transition-colors cursor-pointer disabled:opacity-40 ${
                    isListening
                      ? 'bg-rose-600 text-white animate-pulse'
                      : tokens.composerIconBtn
                  }`}
                >
                  {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>

                {isLoading ? (
                  <button
                    key="stop-thinking-btn"
                    type="button"
                    onClick={handleStopThinking}
                    aria-label="Stop Thinking"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-md shadow-red-600/20 active:scale-95 transition-colors shrink-0 cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Stop Thinking</span>
                  </button>
                ) : (
                  <button
                    key="send-message-btn"
                    type="submit"
                    aria-label="Send message"
                    disabled={!inputText.trim() && !selectedFile}
                    className={`p-2.5 rounded-xl font-bold hover:opacity-90 active:scale-95 disabled:opacity-40 transition-all cursor-pointer ${tokens.sendButton}`}
                  >
                    <Send className="w-4 h-4" />
                  </button>
                )}
              </form>
              <div className={`mt-2 flex items-center justify-between text-[10px] px-2 ${tokens.metaText}`}>
                <span>Step-by-Step AI Reasoning • Supports LaTeX, Images, PDFs, DOCX &amp; Notes</span>
                <span>{formatAcademicLevelLabel(chatLevel)} Active • {chatTheme.name} Theme</span>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
