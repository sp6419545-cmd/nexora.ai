import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Flag,
  Globe,
  Megaphone,
  MessageSquare,
  Power,
  Search,
  Send,
  Trash2,
  Users,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ChatDirectoryUser, ChatReportRecord, ChatRoom, PublicChatMessage } from '../../types';
import {
  deleteChatReportAdmin,
  deleteChatRoomAdmin,
  resolveChatReportAdmin,
  subscribeAllChatRoomsForAdmin,
  subscribeChatReportsForAdmin,
  toggleChatRoomActiveAdmin,
} from '../../services/chatRoomService';
import {
  deletePublicChatMessage,
  sendPublicChatMessage,
  subscribePublicChatMessages,
} from '../../services/publicChatService';
import { formatLastSeenLabel, formatMessageTime } from '../../utils/chatRoomUtils';
import { DEFAULT_NEXORA_AVATAR } from '../../utils/authUtils';
import { formatClassTrackLabel } from '../../utils/xpEngine';

interface AdminChatManagementPanelProps {
  directoryUsers: ChatDirectoryUser[];
  isAuthenticated: boolean;
  onLog: (action: string) => void;
  onToast: (msg: string) => void;
  onError: (msg: string) => void;
}

export const AdminChatManagementPanel: React.FC<AdminChatManagementPanelProps> = ({
  directoryUsers,
  isAuthenticated,
  onLog,
  onToast,
  onError,
}) => {
  const { user, firebaseUser } = useApp();
  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [reports, setReports] = useState<ChatReportRecord[]>([]);
  const [publicMessages, setPublicMessages] = useState<PublicChatMessage[]>([]);
  const [announcementText, setAnnouncementText] = useState('');
  const [postingAnnouncement, setPostingAnnouncement] = useState(false);

  const [roomSearch, setRoomSearch] = useState('');
  const [roomFilter, setRoomFilter] = useState<'all' | 'direct' | 'disabled'>('all');
  const [confirmDeleteRoomId, setConfirmDeleteRoomId] = useState<string | null>(null);
  const [busyRoomId, setBusyRoomId] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return;
    const unsubRooms = subscribeAllChatRoomsForAdmin(setRooms);
    const unsubReports = subscribeChatReportsForAdmin(setReports);
    const unsubPublic = subscribePublicChatMessages(80, (msgs) => setPublicMessages(msgs));
    return () => {
      unsubRooms();
      unsubReports();
      unsubPublic();
    };
  }, [isAuthenticated]);

  const filteredRooms = useMemo(() => {
    const q = roomSearch.trim().toLowerCase();
    return rooms
      .filter((r) => {
        if (roomFilter === 'direct') return r.roomType === 'direct';
        if (roomFilter === 'disabled') return !r.isActive;
        return true;
      })
      .filter((r) => {
        if (!q) return true;
        return (
          (r.name || '').toLowerCase().includes(q) ||
          (r.hostName || '').toLowerCase().includes(q) ||
          r.id.toLowerCase().includes(q)
        );
      });
  }, [rooms, roomSearch, roomFilter]);

  const directChatsCount = rooms.filter((r) => r.roomType === 'direct').length;
  const activeRoomsCount = rooms.filter((r) => r.isActive).length;
  const openReportsCount = reports.filter((r) => r.status !== 'resolved').length;
  const onlineUsersCount = directoryUsers.filter((u) => u.online).length;

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = announcementText.trim();
    if (!text || postingAnnouncement || !firebaseUser?.uid) return;
    setPostingAnnouncement(true);
    try {
      await sendPublicChatMessage({
        sender: {
          uid: firebaseUser.uid,
          name: user.name || 'NEXORA Admin',
          avatar: user.avatar || '',
          avatarKey: user.equippedRewards?.avatarKey,
          grade: user.grade,
          role: 'admin',
          isAdmin: true,
        },
        text,
        isAnnouncement: true,
      });
      setAnnouncementText('');
      onLog(`Posted Public Chat admin announcement: "${text.slice(0, 80)}"`);
      onToast('Official announcement published to Public Chat.');
    } catch (err: any) {
      onError(err?.message || 'Unable to post public announcement.');
    } finally {
      setPostingAnnouncement(false);
    }
  };

  const handleDeletePublicMessage = async (msg: PublicChatMessage) => {
    try {
      await deletePublicChatMessage(msg.id);
      onLog(`Deleted Public Chat message by ${msg.senderName} (${msg.id})`);
      onToast('Public chat message removed.');
    } catch (err: any) {
      onError(err?.message || 'Unable to delete public chat message.');
    }
  };

  const handleToggleRoom = async (room: ChatRoom) => {
    setBusyRoomId(room.id);
    try {
      await toggleChatRoomActiveAdmin(room, !room.isActive);
      const label = !room.isActive ? 'Enabled' : 'Disabled';
      onLog(`${label} chat conversation ${room.name} (${room.id})`);
      onToast(`Conversation "${room.name}" ${label.toLowerCase()}.`);
    } catch (err: any) {
      onError(err?.message || 'Unable to update conversation status.');
    } finally {
      setBusyRoomId(null);
    }
  };

  const handleDeleteRoom = async (room: ChatRoom) => {
    setBusyRoomId(room.id);
    try {
      await deleteChatRoomAdmin(room);
      setConfirmDeleteRoomId(null);
      onLog(`Deleted chat conversation ${room.name} (${room.id})`);
      onToast(`Conversation "${room.name}" removed.`);
    } catch (err: any) {
      onError(err?.message || 'Unable to delete conversation.');
    } finally {
      setBusyRoomId(null);
    }
  };

  const handleResolveReport = async (reportId: string) => {
    try {
      await resolveChatReportAdmin(reportId);
      onLog(`Resolved chat moderation report ${reportId}`);
      onToast('Moderation report marked resolved.');
    } catch (err: any) {
      onError(err?.message || 'Unable to resolve report.');
    }
  };

  const handleDeleteReport = async (reportId: string) => {
    try {
      await deleteChatReportAdmin(reportId);
      onToast('Moderation report deleted.');
    } catch (err: any) {
      onError(err?.message || 'Unable to delete report.');
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            Public Chat Feed
          </p>
          <p className="text-2xl font-black text-slate-900 dark:text-slate-100 tabular-nums mt-1">
            {publicMessages.length}
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            1-to-1 My Chats
          </p>
          <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums mt-1">
            {activeRoomsCount} / {directChatsCount || rooms.length}
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            Chat Users Online
          </p>
          <p className="text-2xl font-black text-indigo-600 dark:text-indigo-400 tabular-nums mt-1">
            {onlineUsersCount} / {directoryUsers.length + 1}
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            Open Reports
          </p>
          <p className="text-2xl font-black text-rose-600 dark:text-rose-400 tabular-nums mt-1">
            {openReportsCount}
          </p>
        </div>
      </div>

      {/* Public Chat Announcements & Live Feed Moderation */}
      <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Globe className="w-4 h-4 text-indigo-600" />
              <span>Public Chat Moderation &amp; Announcements</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Publish highlighted announcements to all students or remove inappropriate Public Chat posts immediately.
            </p>
          </div>
        </div>

        <form onSubmit={handlePublishAnnouncement} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            maxLength={2000}
            value={announcementText}
            onChange={(e) => setAnnouncementText(e.target.value)}
            placeholder="Write an official Public Chat announcement for all NEXORA scholars..."
            className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none"
          />
          <button
            type="submit"
            disabled={postingAnnouncement || !announcementText.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Megaphone className="w-3.5 h-3.5" />
            <span>{postingAnnouncement ? 'Publishing...' : 'Post Announcement'}</span>
            <Send className="w-3 h-3" />
          </button>
        </form>

        <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
          {publicMessages.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              No messages in Public Chat yet.
            </p>
          ) : (
            [...publicMessages].reverse().map((msg) => (
              <div key={msg.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      {msg.senderName}
                    </span>
                    {msg.isAnnouncement && (
                      <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 text-[10px] font-bold uppercase">
                        Announcement
                      </span>
                    )}
                    <span className="text-[10px] text-slate-400 tabular-nums">
                      {formatMessageTime(msg.timestampMs || msg.timestamp)}
                    </span>
                  </div>
                  {msg.text && (
                    <p className="text-slate-700 dark:text-slate-300 break-words">{msg.text}</p>
                  )}
                  {msg.imageUrl && (
                    <span className="inline-block text-[10px] font-semibold text-indigo-500">
                      [Attached Image]
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeletePublicMessage(msg)}
                  aria-label={`Delete message by ${msg.senderName}`}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Direct Conversations Governance Table (Metadata-only, privacy-preserving) */}
      <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-indigo-600" />
              <span>1-to-1 Direct Conversations ({filteredRooms.length})</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Monitor conversation status and safety flags without exposing private message content.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'direct', 'disabled'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setRoomFilter(f)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize whitespace-nowrap cursor-pointer ${
                  roomFilter === f
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {f === 'direct' ? '1-to-1 DMs' : f}
              </button>
            ))}
          </div>
        </div>

        <div className="relative max-w-md">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={roomSearch}
            onChange={(e) => setRoomSearch(e.target.value)}
            placeholder="Search by participant or conversation ID..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-400 uppercase tracking-wider font-bold text-[11px]">
              <tr>
                <th className="py-3 pr-3">Conversation</th>
                <th className="py-3 px-3">Type</th>
                <th className="py-3 px-3">Participants</th>
                <th className="py-3 px-3">Created</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 pl-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {filteredRooms.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500 dark:text-slate-400">
                    No conversations match the current filter.
                  </td>
                </tr>
              ) : (
                filteredRooms.map((room) => {
                  const participantNames = (room.participantUids || [])
                    .map((uid) => room.participantInfo?.[uid]?.name || uid.slice(0, 6))
                    .slice(0, 4);
                  const createdLabel = room.createdAtMs
                    ? new Date(room.createdAtMs).toLocaleDateString([], {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })
                    : '—';

                  return (
                    <tr key={room.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 pr-3">
                        <p className="font-bold text-slate-900 dark:text-slate-100">{room.name}</p>
                        <p className="text-[10px] font-mono text-slate-400 truncate max-w-[200px]">
                          {room.id}
                        </p>
                      </td>

                      <td className="py-3 px-3 text-[11px] font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {room.roomType === 'direct' ? '1-to-1 DM' : 'Legacy Room'}
                      </td>

                      <td className="py-3 px-3">
                        <span className="font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                          {room.participantUids.length} members
                        </span>
                        <p className="text-[10px] text-slate-400 truncate max-w-[200px]">
                          {participantNames.join(', ')}
                          {room.participantUids.length > 4 ? '…' : ''}
                        </p>
                      </td>

                      <td className="py-3 px-3 text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                        {createdLabel}
                      </td>

                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-lg text-[10px] font-bold ${
                            room.isActive
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                          }`}
                        >
                          {room.isActive ? 'Active' : 'Disabled'}
                        </span>
                      </td>

                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyRoomId === room.id}
                            onClick={() => void handleToggleRoom(room)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 font-bold text-[11px] cursor-pointer"
                          >
                            <Power className="w-3 h-3" />
                            <span>{room.isActive ? 'Disable' : 'Enable'}</span>
                          </button>

                          {confirmDeleteRoomId === room.id ? (
                            <>
                              <button
                                type="button"
                                disabled={busyRoomId === room.id}
                                onClick={() => void handleDeleteRoom(room)}
                                className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold text-[11px] cursor-pointer"
                              >
                                Confirm Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteRoomId(null)}
                                className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold text-[11px] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteRoomId(room.id)}
                              aria-label={`Delete conversation ${room.name}`}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Chat Users Status + Moderation Reports */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
          <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-600" />
            <span>Registered Chat Directory ({directoryUsers.length})</span>
          </h3>
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
            {directoryUsers.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">
                No peer users synced in chat directory yet.
              </p>
            ) : (
              directoryUsers.map((u) => (
                <div key={u.uid} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={u.photoURL || DEFAULT_NEXORA_AVATAR}
                      alt={u.name}
                      referrerPolicy="no-referrer"
                      className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                    />
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 dark:text-slate-100 truncate">
                        {u.name}
                      </p>
                      <p className="text-[10px] text-slate-400 truncate">
                        {formatClassTrackLabel(u.grade)}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-[11px] font-bold whitespace-nowrap ${
                      u.online ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                    }`}
                  >
                    {u.online ? 'Online' : formatLastSeenLabel(u.lastSeen)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
          <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Flag className="w-4 h-4 text-rose-600" />
            <span>Reported Chat Issues ({reports.length})</span>
          </h3>
          <div className="max-h-72 overflow-y-auto space-y-2.5">
            {reports.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">
                No abuse or spam reports submitted.
              </p>
            ) : (
              reports.map((rep) => (
                <div
                  key={rep.id}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 flex items-start justify-between gap-3 text-xs"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          rep.status === 'resolved'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                            : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                        }`}
                      >
                        {rep.status || 'open'}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700 text-[10px] font-bold">
                        {rep.chatId === 'public_chat' ? 'Public Chat' : '1-to-1 DM'}
                      </span>
                    </div>
                    <p className="font-semibold text-slate-800 dark:text-slate-100">{rep.reason}</p>
                    <p className="text-[10px] text-slate-400 tabular-nums truncate">
                      Chat: {rep.chatId}
                      {rep.messageId ? ` · Msg: ${rep.messageId}` : ''} ·{' '}
                      {rep.createdAt ? new Date(rep.createdAt).toLocaleDateString() : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {rep.status !== 'resolved' && (
                      <button
                        type="button"
                        onClick={() => void handleResolveReport(rep.id)}
                        title="Resolve report"
                        className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDeleteReport(rep.id)}
                      title="Delete report"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
