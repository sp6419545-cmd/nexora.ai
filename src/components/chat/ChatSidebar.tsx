import React, { useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Globe,
  MessageSquare,
  Search,
  Users,
} from 'lucide-react';
import { BlockedUserRecord, ChatDirectoryUser, ChatRoom } from '../../types';
import {
  filterChatDirectoryUsers,
  formatLastSeenLabel,
  formatMessageTime,
  resolveRoomDisplayMeta,
} from '../../utils/chatRoomUtils';
import { formatClassTrackLabel } from '../../utils/xpEngine';
import { ChatThemeDefinition, getChatThemeById } from '../../utils/chatThemeUtils';
import { DynamicUserAvatar } from '../common/DynamicUserAvatar';

interface ChatSidebarProps {
  currentUser: {
    uid: string;
    name: string;
    avatar: string;
    avatarKey?: string;
    grade: string;
  };
  channelMode: 'public' | 'direct';
  onSelectChannelMode: (mode: 'public' | 'direct') => void;
  rooms: ChatRoom[];
  directoryUsers: ChatDirectoryUser[];
  blockedUsers: BlockedUserRecord[];
  selectedRoomId: string | null;
  theme?: ChatThemeDefinition;
  onSelectRoom: (room: ChatRoom) => void;
  onStartDirectChat: (peer: ChatDirectoryUser) => Promise<void>;
  onExit: () => void;
}

export const ChatSidebar: React.FC<ChatSidebarProps> = ({
  currentUser,
  channelMode,
  onSelectChannelMode,
  rooms,
  directoryUsers,
  blockedUsers,
  selectedRoomId,
  theme,
  onSelectRoom,
  onStartDirectChat,
  onExit,
}) => {
  const activeTheme = theme || getChatThemeById('light');
  const { tokens } = activeTheme;
  const [tab, setTab] = useState<'chats' | 'users'>('chats');
  const [searchQuery, setSearchQuery] = useState('');
  const [openingPeerUid, setOpeningPeerUid] = useState<string | null>(null);

  const blockedUidSet = new Set(blockedUsers.map((b) => b.uid));

  const totalUnread = rooms.reduce(
    (sum, r) => sum + Math.max(0, r.unreadCounts?.[currentUser.uid] || 0),
    0
  );

  const filteredRooms = rooms.filter((room) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    const meta = resolveRoomDisplayMeta(room, currentUser.uid, directoryUsers);
    return (
      meta.title.toLowerCase().includes(q) ||
      (meta.username || '').toLowerCase().includes(q) ||
      (room.lastMessage || '').toLowerCase().includes(q)
    );
  });

  const filteredUsers = filterChatDirectoryUsers(directoryUsers, currentUser.uid, searchQuery);
  const onlineCount = directoryUsers.filter((u) => u.uid !== currentUser.uid && u.online).length;

  const handlePeerClick = async (peer: ChatDirectoryUser) => {
    if (openingPeerUid) return;
    setOpeningPeerUid(peer.uid);
    try {
      await onStartDirectChat(peer);
      onSelectChannelMode('direct');
      setTab('chats');
    } finally {
      setOpeningPeerUid(null);
    }
  };

  return (
    <aside
      aria-label="NAXORA Chat sidebar"
      className={`w-full md:w-[340px] lg:w-[370px] shrink-0 h-full flex flex-col border-r transition-colors duration-200 ${tokens.sidebarBg} ${tokens.sidebarBorder}`}
    >
      {/* Top Identity & Exit Bar */}
      <div
        className={`px-4 py-3.5 border-b flex items-center justify-between gap-3 ${tokens.sidebarBorder}`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onExit}
            aria-label="Back to Dashboard"
            className={`p-2 rounded-xl transition-colors shrink-0 cursor-pointer ${tokens.headerButton}`}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <DynamicUserAvatar
            src={currentUser.avatar}
            alt={currentUser.name}
            avatarKey={currentUser.avatarKey}
            size="sm"
            isOnline={true}
          />
          <div className="min-w-0">
            <h1 className={`text-sm font-extrabold truncate ${tokens.sidebarHeading}`}>
              NAXORA Chat
            </h1>
            <p className={`text-[11px] truncate ${tokens.sidebarSubtext}`}>
              {currentUser.name} · Online
            </p>
          </div>
        </div>
      </div>

      {/* Primary Channel Switcher: Public Chat | My Chat */}
      <div className={`px-3.5 py-2.5 border-b ${tokens.sidebarSectionBg} ${tokens.sidebarSectionBorder}`}>
        <div className={`grid grid-cols-2 gap-1.5 p-1 rounded-xl ${tokens.tabStripBg}`}>
          <button
            type="button"
            onClick={() => onSelectChannelMode('public')}
            className={`py-2 px-3 min-h-[38px] rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
              channelMode === 'public' ? tokens.primaryBadgeBtn : tokens.tabInactive
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Public Chat</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectChannelMode('direct')}
            className={`py-2 px-3 min-h-[38px] rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
              channelMode === 'direct' ? tokens.primaryBadgeBtn : tokens.tabInactive
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>My Chat</span>
            {totalUnread > 0 && (
              <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black tabular-nums">
                {totalUnread}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Sub-Tabs for 1-to-1 My Chat: Recent DMs | Search Users */}
      <div className={`px-3.5 pt-3 pb-2 space-y-2.5 border-b ${tokens.sidebarBorder}`}>
        <div className={`grid grid-cols-2 gap-1 p-1 rounded-xl ${tokens.tabStripBg}`}>
          <button
            type="button"
            onClick={() => {
              onSelectChannelMode('direct');
              setTab('chats');
            }}
            className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
              tab === 'chats' ? tokens.tabActive : tokens.tabInactive
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>1-to-1 DMs</span>
            {totalUnread > 0 && (
              <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black tabular-nums">
                {totalUnread}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectChannelMode('direct');
              setTab('users');
            }}
            className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
              tab === 'users' ? tokens.tabActive : tokens.tabInactive
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Search Users</span>
            <span className="text-[10px] font-bold text-emerald-500 tabular-nums">
              {onlineCount}
            </span>
          </button>
        </div>

        {/* Search Filter */}
        <div className="relative">
          <Search
            className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${tokens.metaText}`}
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label={tab === 'chats' ? 'Search direct messages' : 'Search registered users'}
            placeholder={
              tab === 'chats'
                ? 'Search your 1-to-1 chats...'
                : 'Search registered scholars by name...'
            }
            className={`w-full pl-9 pr-3 py-2 rounded-xl text-xs outline-none ${tokens.contextSelect}`}
          />
        </div>
      </div>

      {/* Scrollable List Area */}
      <div className={`flex-1 overflow-y-auto divide-y ${tokens.drawerDivider}`}>
        {tab === 'chats' ? (
          filteredRooms.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <div className={`w-11 h-11 rounded-2xl mx-auto flex items-center justify-center ${tokens.accentSoftBox}`}>
                <MessageSquare className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <p className={`text-xs font-bold ${tokens.sidebarHeading}`}>
                  {searchQuery ? 'No matching 1-to-1 chats found' : 'No private chats yet'}
                </p>
                <p className={`text-[11px] leading-relaxed ${tokens.sidebarSubtext}`}>
                  Search for any registered scholar to start a private 1-to-1 conversation, or join the global Public Chat.
                </p>
              </div>
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onSelectChannelMode('public')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${tokens.headerButton}`}
                >
                  Open Public Chat
                </button>
                <button
                  type="button"
                  onClick={() => setTab('users')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${tokens.primaryBadgeBtn}`}
                >
                  Find Classmates
                </button>
              </div>
            </div>
          ) : (
            filteredRooms.map((room) => {
              const meta = resolveRoomDisplayMeta(room, currentUser.uid, directoryUsers);
              const unread = Math.max(0, room.unreadCounts?.[currentUser.uid] || 0);
              const isSelected = channelMode === 'direct' && room.id === selectedRoomId;
              const isBlocked = blockedUidSet.has(meta.peerUid);
              const isPeerTyping = Object.entries(room.typing || {}).some(
                ([uid, ts]) => uid !== currentUser.uid && typeof ts === 'number' && Date.now() - ts < 6000
              );

              return (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => {
                    onSelectChannelMode('direct');
                    onSelectRoom(room);
                  }}
                  className={`w-full text-left px-4 py-3 flex items-center gap-3 transition-colors cursor-pointer ${
                    isSelected ? tokens.sidebarItemActive : tokens.sidebarItemInactive
                  }`}
                >
                  <div className="relative shrink-0">
                    <DynamicUserAvatar
                      src={meta.avatar}
                      alt={meta.title}
                      avatarKey={meta.avatarKey}
                      size="md"
                      isOnline={!isBlocked && meta.online}
                    />
                  </div>

                  <div className="flex-1 min-w-0 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-xs font-extrabold truncate flex items-center gap-1 ${tokens.sidebarHeading}`}>
                        <span>{meta.title}</span>
                        {isBlocked && <Ban className="w-3 h-3 text-rose-500 shrink-0" />}
                      </span>
                      <span className={`text-[10px] font-semibold tabular-nums shrink-0 ${tokens.metaText}`}>
                        {formatMessageTime(room.lastMessageAtMs || room.createdAtMs)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <p className={`text-[11px] truncate ${tokens.sidebarSubtext}`}>
                        {!room.isActive ? (
                          <span className="text-rose-500 font-semibold">Chat Disabled</span>
                        ) : isBlocked ? (
                          <span className="text-rose-500 font-semibold">Blocked</span>
                        ) : isPeerTyping ? (
                          <span className="text-emerald-500 font-semibold">Typing...</span>
                        ) : (
                          room.lastMessage || meta.subtitle
                        )}
                      </p>

                      {unread > 0 && !isBlocked && (
                        <span
                          className={`px-1.5 py-0.5 min-w-[20px] text-center rounded-full text-[10px] font-black tabular-nums shrink-0 ${tokens.primaryBadgeBtn}`}
                        >
                          {unread}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )
        ) : filteredUsers.length === 0 ? (
          <div className={`p-8 text-center text-xs ${tokens.sidebarSubtext}`}>
            No registered scholars match &ldquo;{searchQuery}&rdquo;.
          </div>
        ) : (
          filteredUsers.map((peer) => {
            const isBlocked = blockedUidSet.has(peer.uid);
            return (
              <button
                key={peer.uid}
                type="button"
                disabled={openingPeerUid === peer.uid}
                onClick={() => handlePeerClick(peer)}
                className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition-colors disabled:opacity-60 cursor-pointer ${tokens.sidebarItemInactive}`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <DynamicUserAvatar
                    src={peer.photoURL}
                    alt={peer.name}
                    avatarKey={peer.avatarKey}
                    size="sm"
                    isOnline={!isBlocked && peer.online}
                  />
                  <div className="min-w-0">
                    <p className={`text-xs font-extrabold truncate flex items-center gap-1 ${tokens.sidebarHeading}`}>
                      <span>{peer.name}</span>
                      {isBlocked && <Ban className="w-3 h-3 text-rose-500 shrink-0" />}
                    </p>
                    <p className={`text-[11px] truncate ${tokens.sidebarSubtext}`}>
                      {peer.username ? `@${peer.username} · ` : ''}
                      {formatClassTrackLabel(peer.grade)} ·{' '}
                      <span className={peer.online && !isBlocked ? 'text-emerald-500 font-semibold' : ''}>
                        {isBlocked ? 'Blocked' : peer.online ? 'Online' : formatLastSeenLabel(peer.lastSeen)}
                      </span>
                    </p>
                  </div>
                </div>

                <span className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 ${tokens.accentSoftBox}`}>
                  {openingPeerUid === peer.uid ? 'Opening...' : 'Message'}
                </span>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
};
