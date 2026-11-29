import React, { useMemo, useState } from 'react';
import {
  Crown,
  Cpu,
  Users,
  Search,
  X,
  LogIn,
  History,
  Sparkles,
  Trophy,
  RotateCcw,
} from 'lucide-react';
import { ChatDirectoryUser, ChessMatchRecord, ChessRoom } from '../../types';
import { ChessDifficulty } from '../../utils/chessEngine';
import { DEFAULT_NEXORA_AVATAR } from '../../utils/authUtils';
import { DynamicUserAvatar } from '../common/DynamicUserAvatar';

const DEFAULT_AVATAR = DEFAULT_NEXORA_AVATAR;

interface ChessLobbyProps {
  isAuthenticated: boolean;
  hasFirebaseUser: boolean;
  signInWithGoogle: () => Promise<boolean>;
  aiDifficulty: ChessDifficulty;
  setAiDifficulty: (d: ChessDifficulty) => void;
  aiHumanColor: 'w' | 'b' | 'random';
  setAiHumanColor: (c: 'w' | 'b' | 'random') => void;
  timeControlSec: number;
  setTimeControlSec: (sec: number) => void;
  friendColorPref: 'w' | 'b';
  setFriendColorPref: (c: 'w' | 'b') => void;
  joinCodeInput: string;
  setJoinCodeInput: (v: string) => void;
  lobbyError: string | null;
  setLobbyError: (v: string | null) => void;
  lobbyStatus: string | null;
  isBusy: boolean;
  pendingChessInvites: ChessRoom[];
  acceptedFriends: ChatDirectoryUser[];
  myRooms: ChessRoom[];
  combinedHistory: ChessMatchRecord[];
  myUid?: string;
  onStartAiMatch: () => void;
  onCreateFriendRoom: (friend?: ChatDirectoryUser) => void;
  onJoinByCode: (e: React.FormEvent) => void;
  onAcceptInvite: (room: ChessRoom) => void;
  onRejectInvite: (roomId: string) => void;
  onCancelRoom?: (roomId: string) => void;
  onOpenRoom: (roomId: string) => void;
}

export const ChessLobby: React.FC<ChessLobbyProps> = ({
  isAuthenticated,
  hasFirebaseUser,
  signInWithGoogle,
  aiDifficulty,
  setAiDifficulty,
  aiHumanColor,
  setAiHumanColor,
  timeControlSec,
  setTimeControlSec,
  friendColorPref,
  setFriendColorPref,
  joinCodeInput,
  setJoinCodeInput,
  lobbyError,
  setLobbyError,
  lobbyStatus,
  isBusy,
  pendingChessInvites,
  acceptedFriends,
  myRooms,
  combinedHistory,
  myUid,
  onStartAiMatch,
  onCreateFriendRoom,
  onJoinByCode,
  onAcceptInvite,
  onRejectInvite,
  onCancelRoom,
  onOpenRoom,
}) => {
  const [friendSearch, setFriendSearch] = useState('');

  const filteredFriends = useMemo(() => {
    const q = friendSearch.trim().toLowerCase();
    if (!q) return acceptedFriends;
    return acceptedFriends.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        (f.username || '').toLowerCase().includes(q)
    );
  }, [acceptedFriends, friendSearch]);

  const activeOngoingRooms = useMemo(
    () => myRooms.filter((r) => r.status === 'active'),
    [myRooms]
  );

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-6 sm:p-8 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/30 text-amber-200 text-xs font-bold">
            <Crown className="w-3.5 h-3.5 text-amber-400" />
            <span>NEXORA Multiplayer & AI Chess Arena</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
            Play Official Chess Live
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            Challenge friends online in real time with integrated live chat, or test your tactics against the legal-move NEXORA AI across Easy, Medium, and Hard difficulty levels.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0 bg-white/5 border border-white/10 rounded-2xl p-3.5 text-xs">
          <Trophy className="w-8 h-8 text-amber-400 shrink-0" />
          <div>
            <p className="font-extrabold text-sm">{combinedHistory.length} Matches Logged</p>
            <p className="text-slate-400 text-[11px]">
              FIDE rules • Castling, En Passant & Promotion
            </p>
          </div>
        </div>
      </div>

      {lobbyError && (
        <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-200 flex items-center justify-between">
          <span>{lobbyError}</span>
          <button onClick={() => setLobbyError(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {lobbyStatus && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-700 dark:text-emerald-200">
          {lobbyStatus}
        </div>
      )}

      {/* Reconnect to Ongoing Multiplayer Match */}
      {isAuthenticated && activeOngoingRooms.length > 0 && (
        <div className="rounded-2xl bg-indigo-50/90 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-700 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <RotateCcw className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-black text-indigo-900 dark:text-indigo-200">
                Ongoing Chess Match Ready ({activeOngoingRooms[0].roomCode})
              </p>
              <p className="text-[11px] text-indigo-700 dark:text-indigo-300 truncate">
                {activeOngoingRooms[0].hostName} vs {activeOngoingRooms[0].guestName || 'Opponent'} • {activeOngoingRooms[0].moveCount} moves
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenRoom(activeOngoingRooms[0].id)}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold cursor-pointer shrink-0"
          >
            Reconnect to Match
          </button>
        </div>
      )}

      {/* Pending Chess Invitations */}
      {isAuthenticated && pendingChessInvites.length > 0 && (
        <div className="rounded-2xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-700 dark:text-amber-300">
            <Sparkles className="w-4 h-4" />
            <span>Incoming Chess Invitations ({pendingChessInvites.length})</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {pendingChessInvites.map((inv) => (
              <div
                key={inv.id}
                className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <DynamicUserAvatar
                    src={inv.hostAvatar}
                    alt={inv.hostName}
                    avatarKey={acceptedFriends.find((f) => f.uid === inv.hostUid)?.avatarKey}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                      {inv.hostName} challenges you!
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Room {inv.roomCode} • {Math.round(inv.timeControlSeconds / 60)}m Rapid
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onAcceptInvite(inv)}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => onRejectInvite(inv.id)}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold cursor-pointer"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main Two Play Modes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Mode 1: Play vs Computer AI */}
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Cpu className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                Play with Computer
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Instant practice against NEXORA's legal-move tactical engine
              </p>
            </div>
          </div>

          <div className="space-y-4 text-xs">
            <div>
              <label className="block font-bold text-slate-500 uppercase tracking-wider text-[10px] mb-1.5">
                AI Difficulty
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['Easy', 'Medium', 'Hard'] as ChessDifficulty[]).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setAiDifficulty(lvl)}
                    className={`py-2.5 rounded-xl font-bold border transition-all cursor-pointer ${
                      aiDifficulty === lvl
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-500 uppercase tracking-wider text-[10px] mb-1.5">
                  Play As
                </label>
                <select
                  value={aiHumanColor}
                  onChange={(e) => setAiHumanColor(e.target.value as any)}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold outline-none"
                >
                  <option value="w">White Pieces</option>
                  <option value="b">Black Pieces</option>
                  <option value="random">Random Color</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-500 uppercase tracking-wider text-[10px] mb-1.5">
                  Time Control
                </label>
                <select
                  value={timeControlSec}
                  onChange={(e) => setTimeControlSec(Number(e.target.value))}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold outline-none"
                >
                  <option value={180}>3 Min Blitz</option>
                  <option value={300}>5 Min Blitz</option>
                  <option value={600}>10 Min Rapid</option>
                  <option value={900}>15 Min Rapid</option>
                </select>
              </div>
            </div>

            <button
              type="button"
              onClick={onStartAiMatch}
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-extrabold text-sm shadow-lg shadow-indigo-500/20 hover:opacity-95 cursor-pointer"
            >
              Start Computer Match ({aiDifficulty})
            </button>
          </div>
        </div>

        {/* Mode 2: Play with Friends Online */}
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                Play with Friends (Real-Time)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Invite any registered user, create a match code, or join by code
              </p>
            </div>
          </div>

          {!isAuthenticated || !hasFirebaseUser ? (
            <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 text-center space-y-3">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Online Multiplayer Chess requires a registered Google account so friends can invite you and save match history.
              </p>
              <button
                type="button"
                onClick={() => signInWithGoogle()}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign in with Google for Online Chess</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4 text-xs">
              <form onSubmit={onJoinByCode} className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    maxLength={8}
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                    placeholder="Enter 6-char room code (e.g. K7M9P2)"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono font-bold uppercase outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isBusy || joinCodeInput.trim().length < 4}
                  className="px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-indigo-600 text-white font-bold disabled:opacity-40 cursor-pointer"
                >
                  Join Room
                </button>
              </form>

              <div className="grid grid-cols-2 gap-3">
                <select
                  value={friendColorPref}
                  onChange={(e) => setFriendColorPref(e.target.value as 'w' | 'b')}
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold outline-none"
                >
                  <option value="w">Host Plays White</option>
                  <option value="b">Host Plays Black</option>
                </select>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onCreateFriendRoom()}
                  className="py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold cursor-pointer disabled:opacity-50"
                >
                  + Create Room Code
                </button>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                    Challenge a User by Name / @username ({filteredFriends.length})
                  </p>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={friendSearch}
                      onChange={(e) => setFriendSearch(e.target.value)}
                      placeholder="Search username..."
                      className="pl-7 pr-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] outline-none"
                    />
                  </div>
                </div>
                {filteredFriends.length === 0 ? (
                  <p className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-slate-400 text-[11px]">
                    {acceptedFriends.length === 0
                      ? 'No other registered users online right now. Create a Room Code above to challenge someone!'
                      : 'No user matches that name or username.'}
                  </p>
                ) : (
                  <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                    {filteredFriends.map((friend) => (
                      <div
                        key={friend.uid}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <DynamicUserAvatar
                            src={friend.photoURL}
                            alt={friend.name}
                            avatarKey={friend.avatarKey}
                            size="sm"
                            isOnline={friend.online}
                          />
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 dark:text-slate-100 truncate">
                              {friend.name}
                            </p>
                            <p className="text-[10px] text-slate-400 truncate">
                              @{friend.username} • {friend.online ? 'Online' : 'Offline'}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onCreateFriendRoom(friend)}
                          className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[11px] cursor-pointer shrink-0"
                        >
                          Invite
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Active Multiplayer Rooms + Match History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {isAuthenticated && myRooms.length > 0 && (
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-3">
            <h3 className="font-bold text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Crown className="w-4 h-4 text-amber-500" />
              <span>Your Multiplayer Rooms</span>
            </h3>
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {myRooms.map((r) => {
                const isLive = r.status === 'waiting' || r.status === 'active';
                return (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 dark:text-slate-100 truncate">
                        {r.hostName} vs {r.guestName || 'Waiting...'}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        Code: <span className="font-mono font-bold">{r.roomCode}</span> •{' '}
                        {r.status.toUpperCase()} • {r.moveCount} moves
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {r.status === 'waiting' && myUid && r.hostUid === myUid && onCancelRoom && (
                        <button
                          type="button"
                          onClick={() => onCancelRoom(r.id)}
                          className="px-2.5 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300 font-bold text-[11px] cursor-pointer"
                        >
                          Cancel Invite
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenRoom(r.id)}
                        className={`px-3 py-1.5 rounded-xl font-bold text-[11px] shrink-0 cursor-pointer ${
                          isLive
                            ? 'bg-indigo-600 text-white'
                            : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {isLive ? 'Resume' : 'Review'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div
          className={`rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-3 ${
            !isAuthenticated || myRooms.length === 0 ? 'lg:col-span-2' : ''
          }`}
        >
          <h3 className="font-bold text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <History className="w-4 h-4 text-indigo-500" />
            <span>Chess Match History</span>
          </h3>
          {combinedHistory.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">
              No completed chess games yet. Play a match against a friend or the Computer AI to record your history!
            </p>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {combinedHistory.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 dark:text-slate-100 truncate">
                      {m.whiteName} vs {m.blackName}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {m.reason} ({m.moveCount} moves)
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold text-[10px] uppercase">
                      {m.mode === 'computer' ? `AI • ${m.difficulty}` : 'Multiplayer'}
                    </span>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      {new Date(m.playedAtMs).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
