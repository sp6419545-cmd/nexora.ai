import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Globe,
  LogIn,
  MessageSquare,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  BlockedUserRecord,
  ChatDirectoryUser,
  ChatRoom,
  ChatRoomMessage,
  PublicChatMessage,
} from '../../types';
import {
  blockChatUser,
  ensureDirectChatRoom,
  markChatRoomMessagesRead,
  sendChatRoomMessage,
  softDeleteChatRoomMessage,
  submitRoomReport,
  subscribeBlockedUsers,
  subscribeChatRoomMessages,
  unblockChatUser,
  updateChatRoomTyping,
} from '../../services/chatRoomService';
import {
  deletePublicChatMessage,
  sendPublicChatMessage,
  submitPublicChatReport,
  subscribePublicChatMessages,
} from '../../services/publicChatService';
import { ChatSidebar } from './ChatSidebar';
import { PublicChatWindow } from './PublicChatWindow';
import { RoomChatWindow } from './RoomChatWindow';
import { ChatThemePicker } from './ChatThemePicker';
import {
  CHAT_THEME_CHANGE_EVENT,
  ChatThemeId,
  getChatThemeById,
  loadSavedChatTheme,
  saveChatTheme,
} from '../../utils/chatThemeUtils';

interface NexoraChatSystemProps {
  onExit: () => void;
}

export const NexoraChatSystem: React.FC<NexoraChatSystemProps> = ({ onExit }) => {
  const {
    user,
    firebaseUser,
    isAuthenticated,
    isAdmin: appIsAdmin,
    signInWithGoogle,
    chatRooms,
    directoryUsers,
    selectedChatRoomId,
    setSelectedChatRoomId,
  } = useApp();

  const [channelMode, setChannelMode] = useState<'public' | 'direct'>(() =>
    selectedChatRoomId ? 'direct' : 'public'
  );
  const [mobileShowThread, setMobileShowThread] = useState<boolean>(
    () => Boolean(selectedChatRoomId) || true
  );
  const [persistedMessages, setPersistedMessages] = useState<ChatRoomMessage[]>([]);
  const [pendingMessages, setPendingMessages] = useState<ChatRoomMessage[]>([]);

  const [publicMessages, setPublicMessages] = useState<PublicChatMessage[]>([]);
  const [publicRawCount, setPublicRawCount] = useState(0);
  const [publicLimit, setPublicLimit] = useState(50);

  const [blockedUsers, setBlockedUsers] = useState<BlockedUserRecord[]>([]);
  const [chatThemeId, setChatThemeId] = useState<ChatThemeId>(() =>
    loadSavedChatTheme(user?.equippedRewards?.chatThemeKey)
  );

  const myUid = firebaseUser?.uid || '';
  const isAdmin = Boolean(appIsAdmin || user?.role === 'admin');
  const activeRoom = chatRooms.find((r) => r.id === selectedChatRoomId) || null;
  const chatTheme = getChatThemeById(chatThemeId);
  const { tokens } = chatTheme;
  const onlineCount =
    directoryUsers.filter((u) => u.uid !== myUid && u.online).length + (isAuthenticated ? 1 : 0);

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

  // Keep selectedChatRoomId deep-links (notifications, chess invites) synced to My Chat
  useEffect(() => {
    if (selectedChatRoomId) {
      setChannelMode('direct');
      setMobileShowThread(true);
    }
  }, [selectedChatRoomId]);

  // Subscribe to global Public Chat stream
  useEffect(() => {
    if (!myUid) {
      setPublicMessages([]);
      setPublicRawCount(0);
      return;
    }
    const unsub = subscribePublicChatMessages(publicLimit, (msgs, count) => {
      setPublicMessages(msgs);
      setPublicRawCount(count);
    });
    return () => unsub();
  }, [myUid, publicLimit]);

  // Subscribe to blocked users list
  useEffect(() => {
    if (!myUid) {
      setBlockedUsers([]);
      return;
    }
    const unsub = subscribeBlockedUsers(myUid, setBlockedUsers);
    return () => unsub();
  }, [myUid]);

  // Subscribe to active 1-to-1 DM messages
  useEffect(() => {
    if (!activeRoom || !myUid) {
      setPersistedMessages([]);
      return;
    }

    const unsub = subscribeChatRoomMessages(activeRoom.id, (msgs) => {
      setPersistedMessages(msgs);
      const unread = msgs.filter((m) => m.senderId !== myUid && !m.readBy.includes(myUid));
      if (unread.length > 0 || (activeRoom.unreadCounts?.[myUid] || 0) > 0) {
        void markChatRoomMessagesRead(activeRoom.id, myUid, unread);
      }
    });

    return () => unsub();
  }, [activeRoom?.id, myUid]);

  // Prune pending messages once confirmed in Firestore snapshot
  useEffect(() => {
    if (persistedMessages.length === 0 || pendingMessages.length === 0) return;
    const confirmed = new Set(persistedMessages.map((m) => m.id));
    setPendingMessages((prev) => prev.filter((m) => !confirmed.has(m.id)));
  }, [persistedMessages]);

  if (!isAuthenticated || !firebaseUser || !myUid) {
    return (
      <div className="flex-1 flex items-center justify-center p-6 bg-slate-50 dark:bg-slate-950">
        <div className="max-w-md w-full p-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl text-center space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 mx-auto flex items-center justify-center">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-extrabold text-slate-900 dark:text-slate-100">
              Sign In Required for NEXORA Chat
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Join Public Chat discussions or message classmates 1-to-1 in My Chat using your authenticated NEXORA scholar account.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5 justify-center">
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign in with Google</span>
            </button>
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Dashboard</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleSelectChannelMode = (mode: 'public' | 'direct') => {
    setChannelMode(mode);
    if (mode === 'public') {
      setMobileShowThread(true);
    } else {
      setMobileShowThread(false);
    }
  };

  const handleSelectRoom = (room: ChatRoom) => {
    setChannelMode('direct');
    setSelectedChatRoomId(room.id);
    setMobileShowThread(true);
  };

  const handleStartDirectChat = async (peer: ChatDirectoryUser) => {
    const room = await ensureDirectChatRoom(
      {
        uid: myUid,
        name: user.name,
        username: user.username,
        photoURL: user.avatar,
        grade: user.grade,
      },
      {
        uid: peer.uid,
        name: peer.name,
        username: peer.username,
        photoURL: peer.photoURL,
        grade: peer.grade,
      }
    );
    setChannelMode('direct');
    setSelectedChatRoomId(room.id);
    setMobileShowThread(true);
  };

  const handleSendMessage = async (payload: {
    text: string;
    messageType?: ChatRoomMessage['messageType'];
    imageUrl?: string;
    fileUrl?: string;
    fileName?: string;
    fileType?: string;
    fileSize?: number;
    replyTo?: ChatRoomMessage['replyTo'];
  }) => {
    if (!activeRoom) return;
    const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const nowMs = Date.now();
    const optimistic: ChatRoomMessage = {
      id: msgId,
      roomId: activeRoom.id,
      senderId: myUid,
      senderName: user.name,
      senderAvatar: user.avatar,
      text: payload.text,
      messageType: payload.messageType || 'text',
      imageUrl: payload.imageUrl,
      fileUrl: payload.fileUrl,
      fileName: payload.fileName,
      fileType: payload.fileType,
      fileSize: payload.fileSize,
      replyTo: payload.replyTo,
      status: 'sending',
      timestamp: new Date(nowMs).toISOString(),
      timestampMs: nowMs,
      deliveredTo: [myUid],
      readBy: [myUid],
    };

    setPendingMessages((prev) => [...prev, optimistic]);
    try {
      await sendChatRoomMessage({
        room: activeRoom,
        sender: { uid: myUid, name: user.name, avatar: user.avatar },
        text: payload.text,
        messageId: msgId,
        options: {
          messageType: payload.messageType,
          imageUrl: payload.imageUrl,
          fileUrl: payload.fileUrl,
          fileName: payload.fileName,
          fileType: payload.fileType,
          fileSize: payload.fileSize,
          replyTo: payload.replyTo,
        },
      });
    } catch {
      setPendingMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, status: 'failed' } : m))
      );
    }
  };

  const handleRetryMessage = async (failedMsg: ChatRoomMessage) => {
    if (!activeRoom) return;
    setPendingMessages((prev) =>
      prev.map((m) => (m.id === failedMsg.id ? { ...m, status: 'sending' } : m))
    );
    try {
      await sendChatRoomMessage({
        room: activeRoom,
        sender: { uid: myUid, name: user.name, avatar: user.avatar },
        text: failedMsg.text,
        messageId: failedMsg.id,
        options: {
          messageType: failedMsg.messageType,
          imageUrl: failedMsg.imageUrl,
          fileUrl: failedMsg.fileUrl,
          fileName: failedMsg.fileName,
          fileType: failedMsg.fileType,
          fileSize: failedMsg.fileSize,
          replyTo: failedMsg.replyTo,
        },
      });
    } catch {
      setPendingMessages((prev) =>
        prev.map((m) => (m.id === failedMsg.id ? { ...m, status: 'failed' } : m))
      );
    }
  };

  const activePeerUid =
    activeRoom?.participantUids.find((uid) => uid !== myUid) || '';
  const isActivePeerBlocked = Boolean(
    activePeerUid && blockedUsers.some((b) => b.uid === activePeerUid)
  );

  const showMobileMain =
    channelMode === 'public' ? mobileShowThread : Boolean(mobileShowThread && activeRoom);

  return (
    <div
      data-chat-theme={chatTheme.id}
      className={`flex-1 flex min-h-0 w-full overflow-hidden transition-colors duration-200 ${tokens.shellBg}`}
    >
      {/* Left Sidebar (Public Chat / My Chat switcher + 1-to-1 DM list & user search) */}
      <div className={`${showMobileMain ? 'hidden md:flex' : 'flex'} w-full md:w-auto h-full`}>
        <ChatSidebar
          currentUser={{
            uid: myUid,
            name: user.name,
            avatar: user.avatar,
            avatarKey: user.equippedRewards?.avatarKey,
            grade: user.grade,
          }}
          channelMode={channelMode}
          onSelectChannelMode={handleSelectChannelMode}
          rooms={chatRooms}
          directoryUsers={directoryUsers}
          blockedUsers={blockedUsers}
          selectedRoomId={selectedChatRoomId}
          theme={chatTheme}
          onSelectRoom={handleSelectRoom}
          onStartDirectChat={handleStartDirectChat}
          onExit={onExit}
        />
      </div>

      {/* Right Main Chat Area */}
      <div className={`${showMobileMain ? 'flex' : 'hidden md:flex'} flex-1 min-w-0 h-full`}>
        {channelMode === 'public' ? (
          <PublicChatWindow
            currentUser={{
              uid: myUid,
              name: user.name,
              avatar: user.avatar,
              avatarKey: user.equippedRewards?.avatarKey,
              grade: user.grade,
              role: user.role,
              isAdmin,
            }}
            messages={publicMessages}
            rawCount={publicRawCount}
            messageLimit={publicLimit}
            onlineCount={onlineCount}
            directoryUsers={directoryUsers}
            themeId={chatThemeId}
            onChangeTheme={handleThemeChange}
            onLoadOlder={() => setPublicLimit((prev) => Math.min(250, prev + 40))}
            onSendMessage={async (payload) => {
              await sendPublicChatMessage({
                sender: {
                  uid: myUid,
                  name: user.name,
                  avatar: user.avatar,
                  avatarKey: user.equippedRewards?.avatarKey,
                  grade: user.grade,
                  role: user.role,
                  isAdmin,
                },
                text: payload.text,
                imageUrl: payload.imageUrl,
                storagePath: payload.storagePath,
                isAnnouncement: payload.isAnnouncement,
              });
            }}
            onDeleteMessage={deletePublicChatMessage}
            onReportMessage={({ reportedUid, messageId, reason }) =>
              submitPublicChatReport({
                reporterUid: myUid,
                reportedUid,
                messageId,
                reason,
              })
            }
            onSwitchToMyChat={() => {
              setChannelMode('direct');
              setMobileShowThread(false);
            }}
            onExitDashboard={onExit}
          />
        ) : activeRoom ? (
          <RoomChatWindow
            room={activeRoom}
            currentUser={{
              uid: myUid,
              name: user.name,
              avatar: user.avatar,
              avatarKey: user.equippedRewards?.avatarKey,
            }}
            directoryUsers={directoryUsers}
            persistedMessages={persistedMessages}
            pendingMessages={pendingMessages}
            isPeerBlocked={isActivePeerBlocked}
            onToggleBlockPeer={async (peer, shouldBlock) => {
              if (shouldBlock) {
                await blockChatUser(myUid, peer);
              } else {
                await unblockChatUser(myUid, peer.uid);
              }
            }}
            themeId={chatThemeId}
            onChangeTheme={handleThemeChange}
            onBackToList={() => setMobileShowThread(false)}
            onSendMessage={handleSendMessage}
            onRetryMessage={handleRetryMessage}
            onDeleteMessage={(msgId) => softDeleteChatRoomMessage(activeRoom.id, msgId)}
            onTypingChange={(typing) => void updateChatRoomTyping(activeRoom.id, myUid, typing)}
            onReportRoom={(reason, reportedUid, messageId) =>
              submitRoomReport({
                reporterUid: myUid,
                reportedUid,
                roomId: activeRoom.id,
                messageId,
                roomCode: activeRoom.roomCode,
                reason,
              })
            }
          />
        ) : (
          <div className={`flex-1 flex flex-col p-6 text-center transition-colors duration-200 ${tokens.threadBg}`}>
            <div className="flex justify-end">
              <ChatThemePicker currentThemeId={chatThemeId} onSelectTheme={handleThemeChange} />
            </div>
            <div className="flex-1 flex flex-col items-center justify-center space-y-5 p-2">
              <div className={`w-16 h-16 rounded-3xl flex items-center justify-center ${tokens.accentSoftBox}`}>
                <MessageSquare className="w-8 h-8" />
              </div>
              <div className="max-w-md space-y-2">
                <h2 className={`text-xl font-extrabold ${tokens.headerTitle}`}>
                  My Chat — Private 1-to-1 Messaging
                </h2>
                <p className={`text-xs leading-relaxed ${tokens.headerSubtitle}`}>
                  Select a direct conversation from the sidebar or switch to Search Users to message any classmate privately 1-to-1.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleSelectChannelMode('public')}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer ${tokens.primaryBadgeBtn}`}
              >
                <Globe className="w-4 h-4" />
                <span>Open Public Chat</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
