import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronUp,
  Flag,
  Globe,
  Image as ImageIcon,
  Loader2,
  Megaphone,
  MessageSquare,
  Send,
  ShieldCheck,
  Smile,
  Trash2,
  X,
} from 'lucide-react';
import { ChatDirectoryUser, PublicChatMessage } from '../../types';
import {
  canSendPublicMessage,
  formatMessageTime,
  PUBLIC_CHAT_WARNING_TEXT,
} from '../../utils/chatRoomUtils';
import { formatClassTrackLabel } from '../../utils/xpEngine';
import { uploadPublicChatImage } from '../../utils/imageUpload';
import { ChatThemeId, getChatThemeById } from '../../utils/chatThemeUtils';
import { ChatThemePicker } from './ChatThemePicker';
import { DynamicUserAvatar } from '../common/DynamicUserAvatar';

const EMOJI_PALETTE = ['😊', '😂', '❤️', '👍', '🔥', '🎯', '📚', '✨', '💡', '👏', '🙌', '💯'];

interface PublicChatWindowProps {
  currentUser: {
    uid: string;
    name: string;
    avatar: string;
    avatarKey?: string;
    grade: string;
    role: 'student' | 'teacher' | 'admin';
    isAdmin: boolean;
  };
  messages: PublicChatMessage[];
  rawCount: number;
  messageLimit: number;
  loadingOlder?: boolean;
  onlineCount: number;
  directoryUsers: ChatDirectoryUser[];
  themeId?: ChatThemeId;
  onChangeTheme?: (themeId: ChatThemeId) => void;
  onLoadOlder: () => void;
  onSendMessage: (payload: {
    text: string;
    imageUrl?: string;
    storagePath?: string;
    isAnnouncement?: boolean;
  }) => Promise<void>;
  onDeleteMessage: (messageId: string) => Promise<void>;
  onReportMessage: (params: {
    reportedUid: string;
    messageId: string;
    reason: string;
  }) => Promise<void>;
  onSwitchToMyChat: () => void;
  onExitDashboard: () => void;
}

export const PublicChatWindow: React.FC<PublicChatWindowProps> = ({
  currentUser,
  messages,
  rawCount,
  messageLimit,
  onlineCount,
  directoryUsers,
  themeId = 'light',
  onChangeTheme,
  onLoadOlder,
  onSendMessage,
  onDeleteMessage,
  onReportMessage,
  onSwitchToMyChat,
  onExitDashboard,
}) => {
  const activeTheme = getChatThemeById(themeId);
  const { tokens } = activeTheme;

  const [draft, setDraft] = useState('');
  const [isAnnouncement, setIsAnnouncement] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [sending, setSending] = useState(false);
  const [cooldownMsg, setCooldownMsg] = useState<string | null>(null);
  const [pendingImage, setPendingImage] = useState<{
    url: string;
    storagePath: string;
    fileName: string;
  } | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);

  const [reportTarget, setReportTarget] = useState<{
    messageId: string;
    reportedUid: string;
    reportedName: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [reporting, setReporting] = useState(false);
  const [reportDone, setReportDone] = useState(false);

  const lastSentRef = useRef<number>(0);
  const threadEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImageError(null);
    setUploadingImage(true);
    try {
      const uploaded = await uploadPublicChatImage(file, currentUser.uid);
      setPendingImage({
        url: uploaded.url,
        storagePath: uploaded.storagePath,
        fileName: file.name,
      });
    } catch (err: any) {
      setImageError(err?.message || 'Unable to upload image.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending || uploadingImage) return;
    const text = draft.trim();
    if (!text && !pendingImage) return;

    const nowMs = Date.now();
    const gate = canSendPublicMessage(lastSentRef.current, nowMs);
    if (!gate.allowed) {
      const waitSec = Math.max(1, Math.ceil(gate.waitMs / 1000));
      setCooldownMsg(`Please wait ${waitSec}s before sending another public message.`);
      return;
    }

    setCooldownMsg(null);
    setSending(true);
    const imgToSend = pendingImage;
    const announceFlag = Boolean(currentUser.isAdmin && isAnnouncement);

    setDraft('');
    setPendingImage(null);
    setIsAnnouncement(false);
    setShowEmojiPicker(false);

    try {
      await onSendMessage({
        text,
        ...(imgToSend ? { imageUrl: imgToSend.url, storagePath: imgToSend.storagePath } : {}),
        isAnnouncement: announceFlag,
      });
      lastSentRef.current = Date.now();
    } catch (err: any) {
      setCooldownMsg(err?.message || 'Failed to post message. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget || !reportReason.trim() || reporting) return;
    setReporting(true);
    try {
      await onReportMessage({
        reportedUid: reportTarget.reportedUid,
        messageId: reportTarget.messageId,
        reason: reportReason.trim(),
      });
      setReportDone(true);
      setReportReason('');
      window.setTimeout(() => {
        setReportTarget(null);
        setReportDone(false);
      }, 1400);
    } finally {
      setReporting(false);
    }
  };

  const hasOlder = rawCount >= messageLimit;

  return (
    <section
      aria-label="NEXORA Public Chat"
      data-chat-theme={activeTheme.id}
      className={`flex-1 min-w-0 h-full flex flex-col relative transition-colors duration-200 ${tokens.threadBg}`}
    >
      {/* Header */}
      <header
        className={`px-3 sm:px-4 py-3 border-b flex items-center justify-between gap-2.5 shrink-0 relative z-20 transition-colors duration-200 ${tokens.headerBg} ${tokens.headerBorder}`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onExitDashboard}
            aria-label="Back to Dashboard"
            className={`md:hidden p-2 rounded-xl shrink-0 cursor-pointer ${tokens.headerButton}`}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${tokens.accentSoftBox}`}>
            <Globe className="w-5 h-5" />
          </div>

          <div className="min-w-0">
            <h2 className={`text-sm font-extrabold truncate flex items-center gap-1.5 ${tokens.headerTitle}`}>
              <span>Public Chat</span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-500">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>{onlineCount} online</span>
              </span>
            </h2>
            <p className={`text-[11px] truncate ${tokens.headerSubtitle}`}>
              Global student community stream &amp; official announcements
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onSwitchToMyChat}
            className={`md:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer ${tokens.primaryBadgeBtn}`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>My Chat</span>
          </button>

          {onChangeTheme && (
            <ChatThemePicker currentThemeId={activeTheme.id} onSelectTheme={onChangeTheme} />
          )}
        </div>
      </header>

      {/* Mandatory Pinned Safety Warning Banner */}
      <div
        role="note"
        aria-label="Public Chat Safety Warning"
        className="px-4 py-2.5 bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800/70 text-amber-900 dark:text-amber-200 text-xs font-semibold flex items-start sm:items-center gap-2.5 shrink-0"
      >
        <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
        <p className="leading-snug">{PUBLIC_CHAT_WARNING_TEXT}</p>
      </div>

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-3">
        {hasOlder && (
          <div className="flex justify-center pb-2">
            <button
              type="button"
              onClick={onLoadOlder}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${tokens.headerButton}`}
            >
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Load older messages</span>
            </button>
          </div>
        )}

        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-sm mx-auto space-y-2 py-12">
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${tokens.accentSoftBox}`}>
              <Globe className="w-6 h-6" />
            </div>
            <p className={`text-sm font-bold ${tokens.headerTitle}`}>
              Welcome to NEXORA Public Chat
            </p>
            <p className={`text-xs ${tokens.headerSubtitle}`}>
              Say hello, share study tips, or check for official admin updates.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = msg.senderId === currentUser.uid;
            const canDelete = isMine || currentUser.isAdmin;
            const livePeer = directoryUsers.find((u) => u.uid === msg.senderId);
            const avatarKey = isMine ? currentUser.avatarKey : msg.senderAvatarKey || livePeer?.avatarKey;
            const avatarUrl = isMine ? currentUser.avatar : msg.senderAvatar || livePeer?.photoURL || '';
            const gradeBadge = msg.senderGrade ? formatClassTrackLabel(msg.senderGrade) : '';

            if (msg.isAnnouncement) {
              return (
                <div
                  key={msg.id}
                  className="p-3.5 sm:p-4 rounded-2xl border-2 border-indigo-400/60 dark:border-indigo-500/50 bg-indigo-50/90 dark:bg-indigo-950/50 shadow-xs space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-600 text-white text-[10px] font-black uppercase tracking-wider shrink-0">
                        <Megaphone className="w-3 h-3" />
                        Admin Announcement
                      </span>
                      <span className="text-xs font-extrabold text-indigo-950 dark:text-indigo-100 truncate">
                        {msg.senderName}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[10px] font-semibold text-indigo-700/80 dark:text-indigo-300/80 tabular-nums">
                        {formatMessageTime(msg.timestampMs || msg.timestamp)}
                      </span>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => void onDeleteMessage(msg.id)}
                          aria-label="Delete announcement"
                          className="p-1 rounded-lg text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-950/60 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  {msg.imageUrl && (
                    <div className="rounded-xl overflow-hidden bg-black/5">
                      <img
                        src={msg.imageUrl}
                        alt="Announcement attachment"
                        className="max-h-64 w-auto object-contain rounded-xl"
                      />
                    </div>
                  )}
                  {msg.text && (
                    <p className="text-xs sm:text-sm font-medium text-indigo-950 dark:text-indigo-100 whitespace-pre-wrap break-words leading-relaxed">
                      {msg.text}
                    </p>
                  )}
                </div>
              );
            }

            return (
              <div key={msg.id} className={`flex items-end gap-2 group ${isMine ? 'justify-end' : 'justify-start'}`}>
                {!isMine && (
                  <DynamicUserAvatar
                    src={avatarUrl}
                    alt={msg.senderName}
                    avatarKey={avatarKey}
                    size="xs"
                    isOnline={Boolean(livePeer?.online)}
                    className="mb-1"
                  />
                )}

                <div className={`max-w-[82%] sm:max-w-[70%] flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                  {!isMine && (
                    <div className="flex items-center gap-1.5 px-1 mb-0.5 flex-wrap">
                      <span className={`text-[11px] font-bold ${tokens.accentText}`}>
                        {msg.senderName}
                      </span>
                      {msg.senderRole === 'admin' && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-indigo-600 text-white text-[9px] font-black uppercase">
                          <ShieldCheck className="w-2.5 h-2.5" /> Admin
                        </span>
                      )}
                      {gradeBadge && (
                        <span className={`text-[10px] font-medium ${tokens.metaText}`}>
                          · {gradeBadge}
                        </span>
                      )}
                    </div>
                  )}

                  <div
                    className={`rounded-2xl px-3.5 py-2.5 text-xs transition-colors duration-200 ${
                      isMine
                        ? `${tokens.userBubble} rounded-br-sm`
                        : `${tokens.assistantBubble} rounded-bl-sm`
                    }`}
                  >
                    {msg.imageUrl && (
                      <div className="mb-2 rounded-xl overflow-hidden bg-black/10">
                        <img
                          src={msg.imageUrl}
                          alt="Shared in Public Chat"
                          className="max-h-60 w-auto object-contain rounded-xl"
                        />
                      </div>
                    )}

                    {msg.text && (
                      <p className="whitespace-pre-wrap break-words leading-relaxed">
                        {msg.text}
                      </p>
                    )}

                    <div
                      className={`mt-1 flex items-center justify-end gap-1.5 text-[10px] tabular-nums ${
                        isMine ? 'text-white/80' : tokens.metaText
                      }`}
                    >
                      <span>{formatMessageTime(msg.timestampMs || msg.timestamp)}</span>
                    </div>
                  </div>

                  {/* Action Links (Report / Delete) */}
                  <div className="flex items-center gap-2.5 mt-0.5 px-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                    {!isMine && (
                      <button
                        type="button"
                        onClick={() =>
                          setReportTarget({
                            messageId: msg.id,
                            reportedUid: msg.senderId,
                            reportedName: msg.senderName,
                          })
                        }
                        aria-label={`Report message from ${msg.senderName}`}
                        className={`inline-flex items-center gap-1 text-[10px] font-semibold hover:text-rose-500 cursor-pointer ${tokens.metaText}`}
                      >
                        <Flag className="w-3 h-3" /> Report
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => void onDeleteMessage(msg.id)}
                        aria-label="Delete public message"
                        className={`inline-flex items-center gap-1 text-[10px] font-semibold hover:text-rose-500 cursor-pointer ${tokens.metaText}`}
                      >
                        <Trash2 className="w-3 h-3" /> Delete
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={threadEndRef} />
      </div>

      {/* Composer */}
      <div
        className={`border-t px-4 py-3 space-y-2 shrink-0 relative transition-colors duration-200 ${tokens.composerBarBg} ${tokens.composerBarBorder}`}
      >
        {(cooldownMsg || imageError) && (
          <p className="text-xs font-semibold text-rose-500 flex items-center justify-between gap-2">
            <span>{cooldownMsg || imageError}</span>
            <button
              type="button"
              onClick={() => {
                setCooldownMsg(null);
                setImageError(null);
              }}
              className="cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </p>
        )}

        {pendingImage && (
          <div className={`flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-xs ${tokens.accentSoftBox}`}>
            <div className="flex items-center gap-2 min-w-0">
              <img
                src={pendingImage.url}
                alt="Pending upload"
                className="w-10 h-10 rounded-lg object-cover"
              />
              <span className="font-semibold truncate">{pendingImage.fileName}</span>
            </div>
            <button
              type="button"
              onClick={() => setPendingImage(null)}
              aria-label="Remove image"
              className="p-1 hover:text-rose-500 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {currentUser.isAdmin && (
          <label className={`inline-flex items-center gap-2 text-[11px] font-bold cursor-pointer select-none ${tokens.accentText}`}>
            <input
              type="checkbox"
              checked={isAnnouncement}
              onChange={(e) => setIsAnnouncement(e.target.checked)}
              className="rounded border-indigo-400 text-indigo-600 focus:ring-indigo-500"
            />
            <Megaphone className="w-3.5 h-3.5" />
            <span>Highlight as Admin Announcement</span>
          </label>
        )}

        {showEmojiPicker && (
          <div
            className={`absolute bottom-full left-4 mb-2 p-2.5 rounded-2xl border shadow-xl flex flex-wrap gap-1.5 z-20 max-w-xs ${tokens.popoverBg} ${tokens.popoverBorder}`}
          >
            {EMOJI_PALETTE.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => setDraft((prev) => `${prev}${emoji}`)}
                className={`w-8 h-8 rounded-lg text-base flex items-center justify-center cursor-pointer ${tokens.popoverItemHover}`}
              >
                {emoji}
              </button>
            ))}
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleImagePick}
          className="hidden"
        />

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowEmojiPicker((v) => !v)}
            aria-label="Insert emoji"
            className={`p-2.5 min-h-[40px] rounded-xl cursor-pointer ${tokens.composerIconBtn}`}
          >
            <Smile className="w-4 h-4" />
          </button>

          <button
            type="button"
            disabled={uploadingImage}
            onClick={() => fileInputRef.current?.click()}
            aria-label="Upload image to Public Chat"
            className={`p-2.5 min-h-[40px] rounded-xl disabled:opacity-40 cursor-pointer ${tokens.composerIconBtn}`}
          >
            {uploadingImage ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImageIcon className="w-4 h-4" />}
          </button>

          <input
            type="text"
            value={draft}
            maxLength={2000}
            onChange={(e) => setDraft(e.target.value)}
            aria-label="Public Chat message"
            placeholder="Message everyone in NEXORA Public Chat..."
            className={`flex-1 min-w-0 px-4 py-2.5 rounded-xl text-xs outline-none ${tokens.composerBox} ${tokens.composerInput}`}
          />

          <button
            type="submit"
            disabled={sending || uploadingImage || (!draft.trim() && !pendingImage)}
            aria-label="Send public message"
            className={`inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-xl text-xs font-bold disabled:opacity-40 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${tokens.sendButton}`}
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </div>

      {/* Report Modal */}
      {reportTarget && (
        <div
          onClick={() => setReportTarget(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-2xl p-5 space-y-4 shadow-xl ${tokens.modalSurface}`}
          >
            <div className="flex items-center justify-between">
              <h3 className={`text-sm font-extrabold ${tokens.headerTitle}`}>
                Report Public Message from {reportTarget.reportedName}
              </h3>
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                aria-label="Close report dialog"
                className={`p-1 cursor-pointer ${tokens.composerIconBtn}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {reportDone ? (
              <p className="text-xs font-bold text-emerald-500 py-4 text-center">
                Report submitted to NAXORA moderators.
              </p>
            ) : (
              <form onSubmit={handleReportSubmit} className="space-y-3">
                <label className={`block text-xs font-semibold ${tokens.headerSubtitle}`}>
                  Reason for reporting
                </label>
                <textarea
                  rows={3}
                  required
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  placeholder="Spam, inappropriate language, sharing sensitive details..."
                  className={`w-full px-3 py-2 rounded-xl text-xs outline-none ${tokens.contextSelect}`}
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setReportTarget(null)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${tokens.headerButton}`}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={reporting || !reportReason.trim()}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                  >
                    {reporting ? 'Submitting...' : 'Submit Report'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
