import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  Check,
  CheckCheck,
  Clock,
  Download,
  FileText,
  Flag,
  Loader2,
  Paperclip,
  Reply,
  RotateCcw,
  Send,
  ShieldAlert,
  Smile,
  Trash2,
  UserCheck,
  UserCircle2,
  X,
} from 'lucide-react';
import { ChatDirectoryUser, ChatRoom, ChatRoomMessage } from '../../types';
import {
  formatLastSeenLabel,
  formatMessageTime,
  resolveMessageStatus,
  resolveRoomDisplayMeta,
  sortAndDedupeRoomMessages,
} from '../../utils/chatRoomUtils';
import { uploadChatAttachmentWithFallback } from '../../utils/imageUpload';
import { formatClassTrackLabel } from '../../utils/xpEngine';
import { ChatThemeId, getChatThemeById } from '../../utils/chatThemeUtils';
import { ChatThemePicker } from './ChatThemePicker';
import { DynamicUserAvatar } from '../common/DynamicUserAvatar';

const EMOJI_PALETTE = ['😊', '😂', '❤️', '👍', '🔥', '🎯', '📚', '✨', '💡', '👏', '🙌', '💯'];

interface RoomChatWindowProps {
  room: ChatRoom;
  currentUser: { uid: string; name: string; avatar: string; avatarKey?: string };
  directoryUsers: ChatDirectoryUser[];
  persistedMessages: ChatRoomMessage[];
  pendingMessages: ChatRoomMessage[];
  isPeerBlocked: boolean;
  onToggleBlockPeer: (peer: { uid: string; name: string; photoURL?: string }, shouldBlock: boolean) => Promise<void>;
  themeId?: ChatThemeId;
  onChangeTheme?: (themeId: ChatThemeId) => void;
  onBackToList: () => void;
  onSendMessage: (payload: {
    text: string;
    messageType?: ChatRoomMessage['messageType'];
    imageUrl?: string;
    fileUrl?: string;
    fileName?: string;
    fileType?: string;
    fileSize?: number;
    replyTo?: ChatRoomMessage['replyTo'];
  }) => Promise<void>;
  onRetryMessage: (failedMsg: ChatRoomMessage) => Promise<void>;
  onDeleteMessage: (messageId: string) => Promise<void>;
  onTypingChange: (isTyping: boolean) => void;
  onReportRoom: (reason: string, reportedUid: string, messageId?: string) => Promise<void>;
}

function getDateDividerLabel(ms: number): string {
  if (!ms) return '';
  const date = new Date(ms);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86400000);
  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

export const RoomChatWindow: React.FC<RoomChatWindowProps> = ({
  room,
  currentUser,
  directoryUsers,
  persistedMessages,
  pendingMessages,
  isPeerBlocked,
  onToggleBlockPeer,
  themeId = 'light',
  onChangeTheme,
  onBackToList,
  onSendMessage,
  onRetryMessage,
  onDeleteMessage,
  onTypingChange,
  onReportRoom,
}) => {
  const activeTheme = getChatThemeById(themeId);
  const { tokens } = activeTheme;
  const [draft, setDraft] = useState('');
  const [replyToMsg, setReplyToMsg] = useState<ChatRoomMessage | null>(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showProfileDrawer, setShowProfileDrawer] = useState(false);
  const [pendingAttachment, setPendingAttachment] = useState<{
    type: 'image' | 'file';
    url: string;
    fileName: string;
    fileType: string;
    fileSize: number;
  } | null>(null);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportMessageId, setReportMessageId] = useState<string | undefined>(undefined);
  const [reportReason, setReportReason] = useState('');
  const [reporting, setReporting] = useState(false);
  const [reportDone, setReportDone] = useState(false);
  const [blockBusy, setBlockBusy] = useState(false);

  const threadEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const typingTimeoutRef = useRef<number | null>(null);

  const meta = resolveRoomDisplayMeta(room, currentUser.uid, directoryUsers);

  const mergedMessages = useMemo(() => {
    const persistedIds = new Set(persistedMessages.map((m) => m.id));
    const activePending = pendingMessages.filter(
      (pm) => pm.roomId === room.id && !persistedIds.has(pm.id)
    );
    return sortAndDedupeRoomMessages([...persistedMessages, ...activePending]);
  }, [persistedMessages, pendingMessages, room.id]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [mergedMessages.length, room.id]);

  const typingPeers = useMemo(() => {
    const now = Date.now();
    return Object.entries(room.typing || {})
      .filter(([uid, ts]) => uid !== currentUser.uid && typeof ts === 'number' && now - ts < 6000)
      .map(([uid]) => room.participantInfo?.[uid]?.name || meta.title);
  }, [room.typing, room.participantInfo, currentUser.uid, meta.title]);

  const handleDraftChange = (val: string) => {
    setDraft(val);
    onTypingChange(Boolean(val.trim()));
    if (typingTimeoutRef.current !== null) {
      window.clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = window.setTimeout(() => {
      onTypingChange(false);
    }, 2500);
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAttachmentError(null);
    setUploadingAttachment(true);
    try {
      const uploaded = await uploadChatAttachmentWithFallback(file, room.id, currentUser.uid);
      setPendingAttachment({
        type: uploaded.kind,
        url: uploaded.url,
        fileName: uploaded.fileName.slice(0, 120),
        fileType: uploaded.fileType,
        fileSize: uploaded.fileSize,
      });
    } catch (err: any) {
      setAttachmentError(err?.message || 'Unable to attach file right now.');
    } finally {
      setUploadingAttachment(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!room.isActive || isPeerBlocked || uploadingAttachment) return;
    const text = draft.trim();
    if (!text && !pendingAttachment) return;

    const currentReply = replyToMsg
      ? {
          id: replyToMsg.id,
          senderId: replyToMsg.senderId,
          senderName: replyToMsg.senderName,
          text: (replyToMsg.text || replyToMsg.fileName || 'Attachment').slice(0, 180),
        }
      : undefined;

    const attachmentToSend = pendingAttachment;
    setDraft('');
    setReplyToMsg(null);
    setPendingAttachment(null);
    setShowEmojiPicker(false);
    onTypingChange(false);

    await onSendMessage({
      text,
      messageType: attachmentToSend ? attachmentToSend.type : 'text',
      ...(attachmentToSend?.type === 'image' ? { imageUrl: attachmentToSend.url } : {}),
      ...(attachmentToSend?.type === 'file' ? { fileUrl: attachmentToSend.url } : {}),
      ...(attachmentToSend
        ? {
            fileName: attachmentToSend.fileName,
            fileType: attachmentToSend.fileType,
            fileSize: attachmentToSend.fileSize,
          }
        : {}),
      replyTo: currentReply,
    });
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportReason.trim() || reporting) return;
    const targetUid = meta.peerUid || room.hostUid || currentUser.uid;
    setReporting(true);
    try {
      await onReportRoom(reportReason.trim(), targetUid, reportMessageId);
      setReportDone(true);
      setReportReason('');
      window.setTimeout(() => {
        setReportOpen(false);
        setReportMessageId(undefined);
        setReportDone(false);
      }, 1400);
    } finally {
      setReporting(false);
    }
  };

  const handleToggleBlock = async () => {
    if (!meta.peerUid || blockBusy) return;
    setBlockBusy(true);
    try {
      await onToggleBlockPeer(
        {
          uid: meta.peerUid,
          name: meta.title,
          photoURL: meta.avatar,
        },
        !isPeerBlocked
      );
    } finally {
      setBlockBusy(false);
    }
  };

  const messagingDisabled = !room.isActive || isPeerBlocked;

  return (
    <section
      aria-label={`Direct chat with ${meta.title}`}
      data-chat-theme={activeTheme.id}
      className={`flex-1 min-w-0 h-full flex flex-col relative transition-colors duration-200 ${tokens.threadBg}`}
    >
      {/* Top 1-to-1 Header */}
      <header
        className={`px-3 sm:px-4 py-3 border-b flex items-center justify-between gap-3 shrink-0 relative z-20 transition-colors duration-200 ${tokens.headerBg} ${tokens.headerBorder}`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBackToList}
            aria-label="Back to conversations"
            className={`md:hidden p-2 rounded-xl shrink-0 cursor-pointer ${tokens.headerButton}`}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowProfileDrawer((v) => !v)}
            aria-label={`View profile preview for ${meta.title}`}
            className="flex items-center gap-2.5 min-w-0 text-left rounded-xl p-1 -ml-1 hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
          >
            <div className="relative shrink-0">
              <DynamicUserAvatar
                src={meta.avatar}
                alt={meta.title}
                avatarKey={meta.avatarKey}
                size="sm"
                isOnline={!isPeerBlocked && meta.online}
              />
            </div>

            <div className="min-w-0">
              <h2 className={`text-sm font-extrabold truncate flex items-center gap-1.5 ${tokens.headerTitle}`}>
                <span>{meta.title}</span>
                {isPeerBlocked && (
                  <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-500 text-[10px] font-bold">
                    Blocked
                  </span>
                )}
              </h2>
              <p className={`text-[11px] truncate ${tokens.headerSubtitle}`}>
                {typingPeers.length > 0 && !isPeerBlocked ? (
                  <span className="text-emerald-500 font-semibold">typing...</span>
                ) : !room.isActive ? (
                  <span className="text-rose-500 font-semibold">Disabled by administrator</span>
                ) : isPeerBlocked ? (
                  <span className="text-rose-500 font-semibold">You blocked this user</span>
                ) : (
                  meta.subtitle
                )}
              </p>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {onChangeTheme && (
            <ChatThemePicker currentThemeId={activeTheme.id} onSelectTheme={onChangeTheme} />
          )}

          <button
            type="button"
            onClick={() => setShowProfileDrawer((v) => !v)}
            aria-expanded={showProfileDrawer}
            aria-label="Peer profile preview"
            title="View Peer Profile & Safety Controls"
            className={`p-2 rounded-xl transition-colors cursor-pointer ${
              showProfileDrawer ? tokens.tabActive : tokens.headerButton
            }`}
          >
            <UserCircle2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            disabled={blockBusy || !meta.peerUid}
            onClick={() => void handleToggleBlock()}
            aria-label={isPeerBlocked ? 'Unblock user' : 'Block user'}
            title={isPeerBlocked ? 'Unblock user' : 'Block user'}
            className={`p-2 rounded-xl transition-colors cursor-pointer ${
              isPeerBlocked
                ? 'bg-rose-600 text-white hover:bg-rose-700'
                : tokens.headerButton
            }`}
          >
            {isPeerBlocked ? <UserCheck className="w-4 h-4" /> : <Ban className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => {
              setReportMessageId(undefined);
              setReportOpen(true);
            }}
            aria-label="Report user"
            title="Report user or conversation"
            className={`p-2 rounded-xl transition-colors cursor-pointer ${tokens.headerButton}`}
          >
            <Flag className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Split Body (Thread + Optional Mini Peer Profile Preview Drawer) */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Messages Thread */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          {!room.isActive && (
            <div className="px-4 py-2.5 bg-rose-50 dark:bg-rose-950/50 border-b border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>This conversation has been disabled by an administrator. Messaging is read-only.</span>
            </div>
          )}

          {isPeerBlocked && (
            <div className="px-4 py-2.5 bg-rose-50 dark:bg-rose-950/50 border-b border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <Ban className="w-4 h-4 shrink-0" />
                <span>You blocked {meta.title}. Unblock to resume messaging.</span>
              </span>
              <button
                type="button"
                disabled={blockBusy}
                onClick={() => void handleToggleBlock()}
                className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer shrink-0"
              >
                Unblock
              </button>
            </div>
          )}

          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-3">
            {mergedMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center max-w-sm mx-auto space-y-2 py-12">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${tokens.accentSoftBox}`}>
                  <Send className="w-5 h-5" />
                </div>
                <p className={`text-sm font-bold ${tokens.headerTitle}`}>
                  Start a 1-to-1 conversation
                </p>
                <p className={`text-xs ${tokens.headerSubtitle}`}>
                  Messages between you and {meta.title} are private and synced in real time.
                </p>
              </div>
            ) : (
              mergedMessages.map((msg, index) => {
                const prev = index > 0 ? mergedMessages[index - 1] : null;
                const currentDay = getDateDividerLabel(msg.timestampMs);
                const prevDay = prev ? getDateDividerLabel(prev.timestampMs) : '';
                const showDate = currentDay && currentDay !== prevDay;

                if (msg.messageType === 'system') {
                  return (
                    <React.Fragment key={msg.id}>
                      {showDate && (
                        <div className="flex justify-center py-1">
                          <span className={`px-3 py-1 rounded-full text-[10px] font-bold ${tokens.systemPill}`}>
                            {currentDay}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-center py-1">
                        <span className={`px-3 py-1 rounded-xl text-[11px] font-semibold text-center ${tokens.systemPill}`}>
                          {msg.text}
                        </span>
                      </div>
                    </React.Fragment>
                  );
                }

                const isMine = msg.senderId === currentUser.uid;
                const deliveryStatus = resolveMessageStatus(msg, room.participantUids);

                return (
                  <React.Fragment key={msg.id}>
                    {showDate && (
                      <div className="flex justify-center py-1">
                        <span className={`px-3 py-1 rounded-full text-[10px] font-bold ${tokens.systemPill}`}>
                          {currentDay}
                        </span>
                      </div>
                    )}

                    <div className={`flex items-end gap-2 group ${isMine ? 'justify-end' : 'justify-start'}`}>
                      {!isMine && (
                        <DynamicUserAvatar
                          src={msg.senderAvatar}
                          alt={msg.senderName}
                          avatarKey={directoryUsers.find((u) => u.uid === msg.senderId)?.avatarKey}
                          size="xs"
                          className="mb-1"
                        />
                      )}

                      <div className={`max-w-[78%] sm:max-w-[68%] flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                        <div
                          className={`rounded-2xl px-3.5 py-2.5 text-xs transition-colors duration-200 ${
                            isMine
                              ? `${tokens.userBubble} rounded-br-sm`
                              : `${tokens.assistantBubble} rounded-bl-sm`
                          }`}
                        >
                          {msg.replyTo && (
                            <div
                              className={`mb-2 px-2.5 py-1.5 rounded-lg text-[11px] border-l-2 ${
                                isMine ? tokens.replyQuoteMine : tokens.replyQuotePeer
                              }`}
                            >
                              <p className="font-bold truncate">{msg.replyTo.senderName}</p>
                              <p className="truncate opacity-85">{msg.replyTo.text}</p>
                            </div>
                          )}

                          {msg.imageUrl && !msg.deleted && (
                            <div className="mb-2 rounded-xl overflow-hidden bg-black/10">
                              <img
                                src={msg.imageUrl}
                                alt={msg.fileName || 'Shared image'}
                                className="max-h-60 w-auto object-contain rounded-xl"
                              />
                            </div>
                          )}

                          {msg.fileUrl && !msg.deleted && (
                            <a
                              href={msg.fileUrl}
                              download={msg.fileName || 'attachment'}
                              className={`mb-2 flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold ${
                                isMine ? tokens.attachmentCardMine : tokens.attachmentCardPeer
                              }`}
                            >
                              <FileText className="w-4 h-4 shrink-0" />
                              <span className="truncate max-w-[180px]">{msg.fileName || 'Attachment'}</span>
                              <Download className="w-3.5 h-3.5 shrink-0 ml-auto" />
                            </a>
                          )}

                          {msg.text && (
                            <p
                              className={`whitespace-pre-wrap break-words leading-relaxed ${
                                msg.deleted ? 'italic opacity-75' : ''
                              }`}
                            >
                              {msg.text}
                            </p>
                          )}

                          <div
                            className={`mt-1 flex items-center justify-end gap-1.5 text-[10px] tabular-nums ${
                              isMine ? 'text-white/80' : tokens.metaText
                            }`}
                          >
                            <span>{formatMessageTime(msg.timestampMs || msg.timestamp)}</span>
                            {isMine && (
                              <>
                                {deliveryStatus === 'sending' && <Clock className="w-3 h-3" />}
                                {deliveryStatus === 'sent' && <Check className="w-3 h-3" />}
                                {deliveryStatus === 'delivered' && <CheckCheck className="w-3 h-3" />}
                                {deliveryStatus === 'read' && (
                                  <CheckCheck className="w-3.5 h-3.5 text-emerald-300" />
                                )}
                                {deliveryStatus === 'failed' && (
                                  <span className="text-rose-200 font-bold flex items-center gap-1">
                                    <AlertCircle className="w-3 h-3" /> Failed
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                        </div>

                        {/* Actions Row */}
                        <div className="flex items-center gap-2 mt-0.5 px-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                          {isMine && deliveryStatus === 'failed' && (
                            <button
                              type="button"
                              onClick={() => onRetryMessage(msg)}
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-500 hover:underline cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" /> Retry
                            </button>
                          )}
                          {!msg.deleted && deliveryStatus !== 'sending' && (
                            <button
                              type="button"
                              onClick={() => setReplyToMsg(msg)}
                              aria-label="Reply to message"
                              className={`inline-flex items-center gap-1 text-[10px] font-semibold cursor-pointer ${tokens.copyButton}`}
                            >
                              <Reply className="w-3 h-3" /> Reply
                            </button>
                          )}
                          {!isMine && !msg.deleted && (
                            <button
                              type="button"
                              onClick={() => {
                                setReportMessageId(msg.id);
                                setReportOpen(true);
                              }}
                              aria-label="Report message"
                              className={`inline-flex items-center gap-1 text-[10px] font-semibold hover:text-rose-500 cursor-pointer ${tokens.metaText}`}
                            >
                              <Flag className="w-3 h-3" /> Report
                            </button>
                          )}
                          {isMine && !msg.deleted && deliveryStatus !== 'sending' && deliveryStatus !== 'failed' && (
                            <button
                              type="button"
                              onClick={() => onDeleteMessage(msg.id)}
                              aria-label="Delete message"
                              className={`inline-flex items-center gap-1 text-[10px] font-semibold hover:text-rose-500 cursor-pointer ${tokens.metaText}`}
                            >
                              <Trash2 className="w-3 h-3" /> Delete
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </React.Fragment>
                );
              })
            )}
            <div ref={threadEndRef} />
          </div>

          {/* Composer & Attachment / Reply Previews */}
          <div
            className={`border-t px-4 py-3 space-y-2 shrink-0 relative transition-colors duration-200 ${tokens.composerBarBg} ${tokens.composerBarBorder}`}
          >
            {attachmentError && (
              <p className="text-xs font-semibold text-rose-500 flex items-center justify-between">
                <span>{attachmentError}</span>
                <button type="button" onClick={() => setAttachmentError(null)} className="cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </p>
            )}

            {replyToMsg && (
              <div
                className={`flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-xs border-l-2 ${tokens.replyQuotePeer}`}
              >
                <div className="min-w-0">
                  <p className={`font-bold text-[11px] ${tokens.accentText}`}>
                    Replying to {replyToMsg.senderName}
                  </p>
                  <p className="truncate text-[11px] opacity-90">
                    {replyToMsg.text || replyToMsg.fileName || 'Attachment'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setReplyToMsg(null)}
                  aria-label="Cancel reply"
                  className={`p-1 cursor-pointer ${tokens.composerIconBtn}`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {pendingAttachment && (
              <div className={`flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-xs ${tokens.accentSoftBox}`}>
                <div className="flex items-center gap-2 min-w-0">
                  {pendingAttachment.type === 'image' ? (
                    <img
                      src={pendingAttachment.url}
                      alt="Attachment preview"
                      className="w-10 h-10 rounded-lg object-cover"
                    />
                  ) : (
                    <FileText className="w-5 h-5 shrink-0" />
                  )}
                  <span className="font-semibold truncate">{pendingAttachment.fileName}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingAttachment(null)}
                  aria-label="Remove attachment"
                  className="p-1 hover:text-rose-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {showEmojiPicker && (
              <div
                className={`absolute bottom-full left-4 mb-2 p-2.5 rounded-2xl border shadow-xl flex flex-wrap gap-1.5 z-20 max-w-xs ${tokens.popoverBg} ${tokens.popoverBorder}`}
              >
                {EMOJI_PALETTE.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => handleDraftChange(`${draft}${emoji}`)}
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
              accept="image/*,.pdf,.txt,.doc,.docx"
              onChange={(e) => void handleFileSelected(e)}
              className="hidden"
            />

            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <button
                type="button"
                disabled={messagingDisabled}
                onClick={() => setShowEmojiPicker((v) => !v)}
                aria-label="Insert emoji"
                className={`p-2.5 min-h-[40px] rounded-xl disabled:opacity-40 cursor-pointer ${tokens.composerIconBtn}`}
              >
                <Smile className="w-4 h-4" />
              </button>

              <button
                type="button"
                disabled={messagingDisabled || uploadingAttachment}
                onClick={() => fileInputRef.current?.click()}
                aria-label="Attach image or file"
                className={`p-2.5 min-h-[40px] rounded-xl disabled:opacity-40 cursor-pointer ${tokens.composerIconBtn}`}
              >
                {uploadingAttachment ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Paperclip className="w-4 h-4" />
                )}
              </button>

              <input
                type="text"
                disabled={messagingDisabled}
                value={draft}
                onChange={(e) => handleDraftChange(e.target.value)}
                aria-label="Message text"
                placeholder={
                  isPeerBlocked
                    ? 'Unblock user to send messages'
                    : room.isActive
                    ? `Message ${meta.title}...`
                    : 'Messaging paused in disabled conversation'
                }
                className={`flex-1 min-w-0 px-4 py-2.5 rounded-xl text-xs outline-none disabled:opacity-50 ${tokens.composerBox} ${tokens.composerInput}`}
              />

              <button
                type="submit"
                disabled={messagingDisabled || uploadingAttachment || (!draft.trim() && !pendingAttachment)}
                aria-label="Send message"
                className={`inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-xl text-xs font-bold disabled:opacity-40 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${tokens.sendButton}`}
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </form>
          </div>
        </div>

        {/* Mini Peer Profile Preview Drawer */}
        {showProfileDrawer && (
          <aside
            aria-label="Peer profile preview"
            className={`w-72 shrink-0 border-l flex flex-col overflow-y-auto ${tokens.drawerBg} ${tokens.drawerBorder}`}
          >
            <div className={`px-4 py-3 border-b flex items-center justify-between ${tokens.drawerBorder}`}>
              <h3 className={`text-xs font-extrabold ${tokens.headerTitle}`}>
                Contact Info
              </h3>
              <button
                type="button"
                onClick={() => setShowProfileDrawer(false)}
                aria-label="Close contact info"
                className={`p-1 cursor-pointer ${tokens.composerIconBtn}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 flex flex-col items-center text-center space-y-3 border-b border-slate-200/40 dark:border-slate-800/60">
              <DynamicUserAvatar
                src={meta.avatar}
                alt={meta.title}
                avatarKey={meta.avatarKey}
                size="lg"
                isOnline={!isPeerBlocked && meta.online}
              />
              <div className="space-y-1 min-w-0 w-full">
                <p className={`text-sm font-extrabold truncate ${tokens.headerTitle}`}>
                  {meta.title}
                </p>
                {meta.username && (
                  <p className={`text-xs font-mono ${tokens.accentText}`}>@{meta.username}</p>
                )}
                <p className={`text-[11px] ${tokens.headerSubtitle}`}>
                  {formatClassTrackLabel(meta.grade || '10')} ·{' '}
                  {isPeerBlocked
                    ? 'Blocked'
                    : meta.online
                    ? 'Online now'
                    : meta.lastSeen
                    ? formatLastSeenLabel(meta.lastSeen)
                    : 'Offline'}
                </p>
              </div>
            </div>

            <div className="p-4 space-y-2.5">
              <button
                type="button"
                disabled={blockBusy || !meta.peerUid}
                onClick={() => void handleToggleBlock()}
                className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer ${
                  isPeerBlocked
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    : 'bg-rose-500/15 text-rose-600 dark:text-rose-400 hover:bg-rose-500/25'
                }`}
              >
                {isPeerBlocked ? <UserCheck className="w-4 h-4" /> : <Ban className="w-4 h-4" />}
                <span>{isPeerBlocked ? `Unblock ${meta.title}` : `Block ${meta.title}`}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setReportMessageId(undefined);
                  setReportOpen(true);
                }}
                className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer ${tokens.headerButton}`}
              >
                <Flag className="w-4 h-4 text-rose-500" />
                <span>Report User</span>
              </button>
            </div>
          </aside>
        )}
      </div>

      {/* Report Modal */}
      {reportOpen && (
        <div
          onClick={() => setReportOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-2xl p-5 space-y-4 shadow-xl ${tokens.modalSurface}`}
          >
            <div className="flex items-center justify-between">
              <h3 className={`text-sm font-extrabold ${tokens.headerTitle}`}>
                {reportMessageId ? 'Report Message' : `Report ${meta.title}`}
              </h3>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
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
                  Describe the issue for NAXORA Admin review
                </label>
                <textarea
                  rows={3}
                  required
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  placeholder="Spam, inappropriate content, or harassment..."
                  className={`w-full px-3 py-2 rounded-xl text-xs outline-none ${tokens.contextSelect}`}
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setReportOpen(false)}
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
