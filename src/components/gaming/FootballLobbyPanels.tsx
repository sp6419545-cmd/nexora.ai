import React, { useState } from 'react';
import {
  Award,
  CheckCircle2,
  Copy,
  Crown,
  Flame,
  Lock,
  Palette,
  Play,
  RefreshCw,
  Shield,
  Sliders,
  Sparkles,
  Target,
  Trophy,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ChatDirectoryUser, UserInventoryItem } from '../../types';
import {
  FOOTBALL_BALL_OPTIONS,
  FOOTBALL_BOOTS_OPTIONS,
  FOOTBALL_HAIR_OPTIONS,
  FOOTBALL_SPECIAL_CHALLENGES,
  FootballCameraMode,
  FootballCustomization,
  FootballDifficulty,
  FootballGameMode,
  FootballJerseyPattern,
  FootballQuality,
  FootballTeamFormat,
  getFootballDailyMissions,
  getFootballWeeklyMissions,
  ORIGINAL_FOOTBALL_TEAMS,
  TournamentMatchNode,
} from '../../utils/footballEngine';
import type {
  FootballLeaderboardScore,
  FootballMatchHistoryRecord,
  FootballRoom,
} from '../../services/footballService';

export type FootballLobbyTab = 'play' | 'customize' | 'missions' | 'ranks';

interface FootballLobbyPanelsProps {
  tab: FootballLobbyTab;
  setTab: (t: FootballLobbyTab) => void;
  mode: FootballGameMode;
  setMode: (m: FootballGameMode) => void;
  format: FootballTeamFormat;
  setFormat: (f: FootballTeamFormat) => void;
  difficulty: FootballDifficulty;
  setDifficulty: (d: FootballDifficulty) => void;
  durationSec: number;
  setDurationSec: (s: number) => void;
  selectedChallengeId: string;
  setSelectedChallengeId: (id: string) => void;
  cameraMode: FootballCameraMode;
  setCameraMode: (c: FootballCameraMode) => void;
  quality: FootballQuality;
  setQuality: (q: FootballQuality) => void;
  touchControlsMode: 'auto' | 'on' | 'off';
  setTouchControlsMode: (t: 'auto' | 'on' | 'off') => void;
  muted: boolean;
  onToggleMute: () => void;
  customization: FootballCustomization;
  onChangeCustomization: (next: FootballCustomization) => void;
  inventory: UserInventoryItem[];
  tournamentBracket: TournamentMatchNode[];
  tournamentRound: 'QF' | 'SF' | 'FINAL' | 'CHAMPION' | 'ELIMINATED';
  onResetTournament: () => void;
  missionProgress: Record<string, number>;
  careerPoints: number;
  footballStats: {
    wins: number;
    goals: number;
    matches: number;
    tournaments: number;
  };
  leaderboard: FootballLeaderboardScore[];
  history: FootballMatchHistoryRecord[];
  // Online / Private room controls
  isSignedIn: boolean;
  currentUid?: string;
  friends: ChatDirectoryUser[];
  activeRoom: FootballRoom | null;
  publicRooms: FootballRoom[];
  joinCodeInput: string;
  setJoinCodeInput: (v: string) => void;
  roomError: string | null;
  roomBusy: boolean;
  onCreateOnlineRoom: (isPublic: boolean) => void;
  onJoinByCode: () => void;
  onJoinRoomId: (roomId: string) => void;
  onSwitchRoomTeam?: (team: 'A' | 'B') => void;
  onInviteFriend: (friend: ChatDirectoryUser) => void;
  onLeaveRoom: () => void;
  onStartOnlineMatch: () => void;
  onStartOfflineMatch: () => void;
}

const MODE_CARDS: Array<{
  id: FootballGameMode;
  title: string;
  desc: string;
  badge: string;
}> = [
  { id: 'quick_match', title: 'Quick Match', desc: 'Instant kickoff vs Stadium AI', badge: 'Instant' },
  { id: 'bot_match', title: 'Play vs Bots', desc: 'Tactical AI (Easy–Expert)', badge: '4 Levels' },
  { id: 'tournament', title: 'Tournament Cup', desc: '8-Team QF → SF → Final', badge: 'Knockout' },
  { id: 'career', title: 'Career Season', desc: 'Climb Amateur → Legend', badge: 'Season' },
  { id: 'challenge', title: 'Special Challenges', desc: '6 Scenario Missions', badge: '6 Tiers' },
  { id: 'training', title: 'Training Pitch', desc: 'Free shooting & dribble drills', badge: 'Practice' },
  { id: 'local_2p', title: 'Local 2-Player', desc: '2 players • Pick Team A or B', badge: 'Couch 2P' },
  { id: 'local_3p', title: 'Local 3-Player', desc: '3 players on 1 pitch • Pick Teams', badge: 'Trio 3P' },
  { id: 'online', title: 'Online Multiplayer', desc: 'Real-time PvP & Public Rooms', badge: 'Live PvP' },
  { id: 'private', title: 'Private Friend Match', desc: 'Room Code & Direct Invites', badge: 'Invite' },
];

export const FootballLobbyPanels: React.FC<FootballLobbyPanelsProps> = ({
  tab,
  setTab,
  mode,
  setMode,
  format,
  setFormat,
  difficulty,
  setDifficulty,
  durationSec,
  setDurationSec,
  selectedChallengeId,
  setSelectedChallengeId,
  cameraMode,
  setCameraMode,
  quality,
  setQuality,
  touchControlsMode,
  setTouchControlsMode,
  muted,
  onToggleMute,
  customization,
  onChangeCustomization,
  inventory,
  tournamentBracket,
  tournamentRound,
  onResetTournament,
  missionProgress,
  careerPoints,
  footballStats,
  leaderboard,
  history,
  isSignedIn,
  currentUid,
  friends,
  activeRoom,
  publicRooms,
  joinCodeInput,
  setJoinCodeInput,
  roomError,
  roomBusy,
  onCreateOnlineRoom,
  onJoinByCode,
  onJoinRoomId,
  onSwitchRoomTeam,
  onInviteFriend,
  onLeaveRoom,
  onStartOnlineMatch,
  onStartOfflineMatch,
}) => {
  const [copiedCode, setCopiedCode] = useState(false);

  const ownedStoreIds = new Set(inventory.map((i) => i.itemId));
  const todayKey = new Date().toISOString().slice(0, 10);
  const weekKey = `${todayKey.slice(0, 4)}-W${String(
    Math.ceil(
      (Date.now() - new Date(new Date().getFullYear(), 0, 1).getTime()) / (7 * 86400000)
    )
  ).padStart(2, '0')}`;
  const dailyMissions = getFootballDailyMissions(todayKey);
  const weeklyMissions = getFootballWeeklyMissions(weekKey);

  const careerTier =
    careerPoints >= 500
      ? 'NEXORA Legend'
      : careerPoints >= 250
      ? 'Elite Striker'
      : careerPoints >= 100
      ? 'Pro Division'
      : careerPoints >= 35
      ? 'Challenger'
      : 'Amateur Rookie';

  const isMultiplayerMode = mode === 'online' || mode === 'private';

  const handleCopyCode = (code: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(code).catch(() => {});
    }
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  return (
    <div className="space-y-4">
      {/* Top Sub-Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'play' as const, label: 'Match Setup & Modes', icon: Play },
            { id: 'customize' as const, label: 'Team & Player Studio', icon: Palette },
            { id: 'missions' as const, label: 'Missions & Challenges', icon: Target },
            { id: 'ranks' as const, label: 'Leaderboard & History', icon: Trophy },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`football-tab-${item.id}`}
                onClick={() => setTab(item.id)}
                className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  active
                    ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/25'
                    : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold text-slate-200 hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer"
        >
          {muted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-400" />}
          <span>{muted ? 'Audio Muted' : 'Audio On'}</span>
        </button>
      </div>

      {/* TAB 1: PLAY & MODES */}
      {tab === 'play' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Mode Grid (2 columns on lg) */}
          <div className="lg:col-span-2 space-y-4">
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-2">
                Select Game Mode (10 Modes)
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {MODE_CARDS.map((card) => {
                  const selected = mode === card.id;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      data-testid={`football-mode-${card.id}`}
                      onClick={() => {
                        setMode(card.id);
                        if (card.id === 'local_3p' && (format === '1v1' || format === '2v2')) {
                          setFormat('3v3');
                        }
                      }}
                      className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                        selected
                          ? 'bg-emerald-950/70 border-emerald-400 shadow-lg shadow-emerald-500/10'
                          : 'bg-slate-900/90 border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className="text-xs font-black text-white">{card.title}</span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-800 text-emerald-300">
                          {card.badge}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 leading-snug">{card.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Format, Difficulty & Match Length */}
            {!isMultiplayerMode && mode !== 'challenge' && (
              <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 mb-1">
                      Team Format
                    </label>
                    <div className="grid grid-cols-5 gap-1.5">
                      {(['1v1', '2v2', '3v3', '5v5', '11v11'] as FootballTeamFormat[]).map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          data-testid={`football-format-${fmt}`}
                          onClick={() => setFormat(fmt)}
                          className={`py-2 rounded-xl text-[11px] sm:text-xs font-black transition cursor-pointer ${
                            format === fmt
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-950 text-slate-300 border border-slate-800 hover:border-slate-600'
                          }`}
                        >
                          {fmt}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 mb-1">
                      AI Bot Difficulty
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(['easy', 'medium', 'hard', 'expert'] as FootballDifficulty[]).map((diff) => (
                        <button
                          key={diff}
                          type="button"
                          data-testid={`football-diff-${diff}`}
                          onClick={() => setDifficulty(diff)}
                          className={`py-1.5 rounded-xl text-[11px] font-bold capitalize transition cursor-pointer ${
                            difficulty === diff
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-slate-950 text-slate-300 border border-slate-800'
                          }`}
                        >
                          {diff}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 mb-1">
                      Match Duration
                    </label>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[60, 90, 120, 180].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => setDurationSec(sec)}
                          className={`py-2 rounded-xl text-[11px] font-bold transition cursor-pointer ${
                            durationSec === sec
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-950 text-slate-300 border border-slate-800'
                          }`}
                        >
                          {sec}s
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Everyone Can Choose Their Team & Name Players (1P / 2P / 3P + Referee) */}
            {!isMultiplayerMode && mode !== 'challenge' && (
              <div
                data-testid="football-team-player-setup"
                className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-cyan-400" />
                    <span className="text-xs font-extrabold uppercase tracking-wider text-white">
                      Choose Teams &amp; Name Players
                    </span>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-amber-500/15 border border-amber-400/35 text-amber-300">
                    Live Referee Passes to Either Team [B]
                  </span>
                </div>

                {/* Team A & Team B Names + Kit Colors */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-black uppercase text-sky-400">
                        Team A Name &amp; Color
                      </span>
                      <input
                        type="color"
                        aria-label="Team A Jersey Color"
                        value={customization.primaryColor}
                        onChange={(e) =>
                          onChangeCustomization({ ...customization, primaryColor: e.target.value })
                        }
                        className="w-6 h-6 rounded bg-slate-900 border border-slate-700 cursor-pointer"
                      />
                    </div>
                    <input
                      type="text"
                      data-testid="football-team-a-name-input"
                      maxLength={22}
                      value={customization.teamName}
                      onChange={(e) =>
                        onChangeCustomization({ ...customization, teamName: e.target.value })
                      }
                      placeholder="Team A Name"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-bold text-white"
                    />
                  </div>

                  <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-black uppercase text-rose-400">
                        Team B Name &amp; Color
                      </span>
                      <input
                        type="color"
                        aria-label="Team B Jersey Color"
                        value={customization.teamBPrimaryColor || '#dc2626'}
                        onChange={(e) =>
                          onChangeCustomization({
                            ...customization,
                            teamBPrimaryColor: e.target.value,
                          })
                        }
                        className="w-6 h-6 rounded bg-slate-900 border border-slate-700 cursor-pointer"
                      />
                    </div>
                    <input
                      type="text"
                      data-testid="football-team-b-name-input"
                      maxLength={22}
                      value={customization.teamBName || 'Solar Phoenix'}
                      onChange={(e) =>
                        onChangeCustomization({ ...customization, teamBName: e.target.value })
                      }
                      placeholder="Team B Name"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-bold text-white"
                    />
                  </div>
                </div>

                {/* Human Player Slots (P1 always, P2 in 2P/3P, P3 in 3P) */}
                <div
                  className={`grid grid-cols-1 ${
                    mode === 'local_3p'
                      ? 'sm:grid-cols-3'
                      : mode === 'local_2p'
                      ? 'sm:grid-cols-2'
                      : 'sm:grid-cols-1'
                  } gap-2.5`}
                >
                  {/* P1 Slot */}
                  <div className="p-2.5 rounded-xl bg-slate-950 border border-sky-500/35 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black text-sky-300">Player 1 (WASD)</span>
                      <div className="flex gap-1">
                        {(['A', 'B'] as const).map((t) => {
                          const curTeam = mode === 'training' ? 'A' : customization.player1Team || 'A';
                          return (
                            <button
                              key={t}
                              type="button"
                              disabled={mode === 'training' && t === 'B'}
                              data-testid={`football-p1-team-${t}`}
                              onClick={() =>
                                onChangeCustomization({ ...customization, player1Team: t })
                              }
                              className={`px-2 py-0.5 rounded text-[10px] font-black cursor-pointer ${
                                curTeam === t
                                  ? t === 'A'
                                    ? 'bg-sky-500 text-slate-950'
                                    : 'bg-rose-500 text-white'
                                  : 'bg-slate-800 text-slate-400'
                              }`}
                            >
                              Team {t}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <input
                      type="text"
                      data-testid="football-p1-name-input"
                      maxLength={18}
                      value={customization.playerName}
                      onChange={(e) =>
                        onChangeCustomization({ ...customization, playerName: e.target.value })
                      }
                      placeholder="Player 1 Name"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-bold text-white"
                    />
                  </div>

                  {/* P2 Slot (Local 2P / Local 3P) */}
                  {(mode === 'local_2p' || mode === 'local_3p') && (
                    <div className="p-2.5 rounded-xl bg-slate-950 border border-rose-500/35 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black text-rose-300">Player 2 (Arrows)</span>
                        <div className="flex gap-1">
                          {(['A', 'B'] as const).map((t) => {
                            const curTeam = customization.player2Team || 'B';
                            return (
                              <button
                                key={t}
                                type="button"
                                data-testid={`football-p2-team-${t}`}
                                onClick={() =>
                                  onChangeCustomization({ ...customization, player2Team: t })
                                }
                                className={`px-2 py-0.5 rounded text-[10px] font-black cursor-pointer ${
                                  curTeam === t
                                    ? t === 'A'
                                      ? 'bg-sky-500 text-slate-950'
                                      : 'bg-rose-500 text-white'
                                    : 'bg-slate-800 text-slate-400'
                                }`}
                              >
                                Team {t}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <input
                        type="text"
                        data-testid="football-p2-name-input"
                        maxLength={18}
                        value={customization.player2Name || 'Player 2'}
                        onChange={(e) =>
                          onChangeCustomization({ ...customization, player2Name: e.target.value })
                        }
                        placeholder="Player 2 Name"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-bold text-white"
                      />
                    </div>
                  )}

                  {/* P3 Slot (Local 3P) */}
                  {mode === 'local_3p' && (
                    <div className="p-2.5 rounded-xl bg-slate-950 border border-amber-500/35 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black text-amber-300">Player 3 (IJKL)</span>
                        <div className="flex gap-1">
                          {(['A', 'B'] as const).map((t) => {
                            const curTeam = customization.player3Team || 'A';
                            return (
                              <button
                                key={t}
                                type="button"
                                data-testid={`football-p3-team-${t}`}
                                onClick={() =>
                                  onChangeCustomization({ ...customization, player3Team: t })
                                }
                                className={`px-2 py-0.5 rounded text-[10px] font-black cursor-pointer ${
                                  curTeam === t
                                    ? t === 'A'
                                      ? 'bg-sky-500 text-slate-950'
                                      : 'bg-rose-500 text-white'
                                    : 'bg-slate-800 text-slate-400'
                                }`}
                              >
                                Team {t}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <input
                        type="text"
                        data-testid="football-p3-name-input"
                        maxLength={18}
                        value={customization.player3Name || 'Player 3'}
                        onChange={(e) =>
                          onChangeCustomization({ ...customization, player3Name: e.target.value })
                        }
                        placeholder="Player 3 Name"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-bold text-white"
                      />
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Mode-Specific Panel: Tournament Bracket */}
            {mode === 'tournament' && (
              <div className="p-4 rounded-2xl bg-slate-900 border border-amber-500/40 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-amber-400" />
                    <span className="text-xs font-extrabold text-amber-300">
                      NEXORA Cup Knockout Bracket • Current Stage: {tournamentRound}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onResetTournament}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 text-[11px] font-bold text-slate-200 hover:bg-slate-700 flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>New Cup</span>
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(['QF', 'SF', 'FINAL'] as const).map((r) => (
                    <div key={r} className="space-y-1.5">
                      <p className="text-[10px] font-black uppercase text-slate-400">{r}</p>
                      {tournamentBracket
                        .filter((m) => m.round === r)
                        .map((m) => (
                          <div
                            key={m.id}
                            className={`p-2 rounded-xl border text-[11px] ${
                              m.isPlayerMatch
                                ? 'bg-emerald-950/60 border-emerald-500/50'
                                : 'bg-slate-950 border-slate-800'
                            }`}
                          >
                            <div className="flex justify-between font-bold text-white">
                              <span className="truncate">{m.homeName}</span>
                              <span>{m.homeScore ?? '-'}</span>
                            </div>
                            <div className="flex justify-between text-slate-400">
                              <span className="truncate">{m.awayName}</span>
                              <span>{m.awayScore ?? '-'}</span>
                            </div>
                          </div>
                        ))}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Mode-Specific Panel: Career Season */}
            {mode === 'career' && (
              <div className="p-4 rounded-2xl bg-slate-900 border border-indigo-500/40 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase text-indigo-300">
                    Career Division Rank
                  </p>
                  <p className="text-base font-black text-white">{careerTier}</p>
                  <p className="text-xs text-slate-400">
                    Season Points: <strong className="text-amber-300">{careerPoints}</strong> • Wins earn +30 pts, Draws +12 pts
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-bold text-slate-300">
                    Matches: {footballStats.matches} • Wins: {footballStats.wins}
                  </p>
                  <p className="text-xs font-bold text-emerald-400">
                    Career Goals: {footballStats.goals}
                  </p>
                </div>
              </div>
            )}

            {/* Mode-Specific Panel: Special Challenges */}
            {mode === 'challenge' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {FOOTBALL_SPECIAL_CHALLENGES.map((ch) => {
                  const active = selectedChallengeId === ch.id;
                  const done = (missionProgress[ch.metric] || 0) >= 1;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setSelectedChallengeId(ch.id)}
                      className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                        active
                          ? 'bg-amber-950/60 border-amber-400'
                          : 'bg-slate-900 border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-white">{ch.title}</span>
                        {done ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        ) : (
                          <span className="text-[10px] font-bold text-amber-300 shrink-0">
                            +{ch.rewardXp} XP
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1">{ch.description}</p>
                      <p className="text-[10px] font-bold text-slate-500 mt-1 uppercase">
                        {ch.format} • {ch.difficulty} • {ch.durationSec}s
                      </p>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Mode-Specific Panel: Online & Private Multiplayer */}
            {isMultiplayerMode && (
              <div className="p-4 rounded-2xl bg-slate-900 border border-cyan-500/40 space-y-3">
                {!isSignedIn ? (
                  <p className="text-xs text-amber-300 font-bold">
                    Please sign in with Google in NEXORA to host or join live online multiplayer rooms.
                  </p>
                ) : activeRoom ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-[11px] uppercase font-bold text-cyan-300">
                          Waiting Room • {activeRoom.format} ({activeRoom.players.length}/{activeRoom.maxPlayers})
                        </p>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-lg font-black tracking-widest text-white">
                            {activeRoom.roomCode}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyCode(activeRoom.roomCode)}
                            className="px-2 py-1 rounded-lg bg-slate-800 text-[11px] font-bold text-cyan-300 flex items-center gap-1 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                            <span>{copiedCode ? 'Copied!' : 'Copy Code'}</span>
                          </button>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={onLeaveRoom}
                        className="px-3 py-1.5 rounded-xl bg-rose-600/20 border border-rose-500/40 text-xs font-bold text-rose-300 cursor-pointer"
                      >
                        Leave Room
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {activeRoom.players.map((p) => {
                        const isMe = currentUid && p.uid === currentUid;
                        return (
                          <div
                            key={p.uid}
                            className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                                  p.team === 'A' ? 'bg-blue-400' : 'bg-rose-400'
                                }`}
                              />
                              <span className="text-xs font-bold text-white truncate">{p.name}</span>
                            </div>
                            {isMe && onSwitchRoomTeam ? (
                              <div className="flex items-center gap-1 shrink-0">
                                {(['A', 'B'] as const).map((t) => (
                                  <button
                                    key={t}
                                    type="button"
                                    disabled={roomBusy}
                                    onClick={() => onSwitchRoomTeam(t)}
                                    className={`px-2 py-0.5 rounded text-[10px] font-black cursor-pointer ${
                                      p.team === t
                                        ? t === 'A'
                                          ? 'bg-blue-500 text-white'
                                          : 'bg-rose-500 text-white'
                                        : 'bg-slate-800 text-slate-400'
                                    }`}
                                  >
                                    Team {t}
                                  </button>
                                ))}
                              </div>
                            ) : (
                              <span className="text-[10px] font-bold text-emerald-400 shrink-0">
                                Team {p.team} • Ready
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {friends.length > 0 && activeRoom.players.length < activeRoom.maxPlayers && (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-bold text-slate-400">Invite NEXORA Friends:</p>
                        <div className="flex flex-wrap gap-1.5">
                          {friends.slice(0, 6).map((f) => (
                            <button
                              key={f.uid}
                              type="button"
                              onClick={() => onInviteFriend(f)}
                              className="px-2.5 py-1.5 rounded-xl bg-indigo-600/20 border border-indigo-500/40 text-[11px] font-bold text-indigo-200 hover:bg-indigo-600/40 flex items-center gap-1 cursor-pointer"
                            >
                              <UserPlus className="w-3 h-3" />
                              <span>{f.name}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={activeRoom.players.length < 2 || roomBusy}
                      onClick={onStartOnlineMatch}
                      className="w-full py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 font-black text-sm disabled:opacity-45 cursor-pointer"
                    >
                      {activeRoom.players.length < 2
                        ? 'Waiting for opponent to join room...'
                        : 'Start Live 3D Match'}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {(['1v1', '2v2', '3v3', '5v5', '11v11'] as FootballTeamFormat[]).map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => setFormat(fmt)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer ${
                            format === fmt
                              ? 'bg-cyan-500 text-slate-950'
                              : 'bg-slate-950 text-slate-300 border border-slate-800'
                          }`}
                        >
                          {fmt} Online
                        </button>
                      ))}
                      <button
                        type="button"
                        disabled={roomBusy}
                        onClick={() => onCreateOnlineRoom(mode === 'online')}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer"
                      >
                        {mode === 'online' ? '+ Create Public Room' : '+ Create Private Room'}
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={joinCodeInput}
                        onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                        placeholder="Enter 6-char Room Code..."
                        maxLength={8}
                        className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-bold text-white uppercase tracking-wider"
                      />
                      <button
                        type="button"
                        disabled={roomBusy || joinCodeInput.trim().length < 4}
                        onClick={onJoinByCode}
                        className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold disabled:opacity-45 cursor-pointer"
                      >
                        Join Code
                      </button>
                    </div>

                    {roomError && <p className="text-xs font-bold text-rose-400">{roomError}</p>}

                    {mode === 'online' && publicRooms.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-bold text-slate-400">Open Public Rooms</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {publicRooms.map((r) => (
                            <div
                              key={r.id}
                              className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-white truncate">
                                  {r.hostName} ({r.format})
                                </p>
                                <p className="text-[10px] text-slate-400">
                                  Code {r.roomCode} • {r.players.length}/{r.maxPlayers}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => onJoinRoomId(r.id)}
                                className="px-3 py-1.5 rounded-lg bg-cyan-600 text-white text-[11px] font-bold cursor-pointer"
                              >
                                Join
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Summary, Graphics & Kick Off Card */}
          <div className="space-y-3">
            <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
              <div className="flex items-center gap-2 text-xs font-extrabold text-white">
                <Sliders className="w-4 h-4 text-emerald-400" />
                <span>3D Stadium &amp; Controls</span>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">
                  Graphics Quality
                </label>
                <div className="grid grid-cols-4 gap-1">
                  {(['auto', 'low', 'medium', 'high'] as FootballQuality[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setQuality(q)}
                      className={`py-1.5 rounded-lg text-[11px] font-bold capitalize cursor-pointer ${
                        quality === q
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-950 text-slate-400 border border-slate-800'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">
                  Camera Angle
                </label>
                <div className="grid grid-cols-3 gap-1">
                  {(['broadcast', 'action', 'dynamic'] as FootballCameraMode[]).map((cam) => (
                    <button
                      key={cam}
                      type="button"
                      onClick={() => setCameraMode(cam)}
                      className={`py-1.5 rounded-lg text-[11px] font-bold capitalize cursor-pointer ${
                        cameraMode === cam
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-950 text-slate-400 border border-slate-800'
                      }`}
                    >
                      {cam}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">
                  On-Screen Touch Controls
                </label>
                <div className="grid grid-cols-3 gap-1">
                  {(['auto', 'on', 'off'] as const).map((tc) => (
                    <button
                      key={tc}
                      type="button"
                      onClick={() => setTouchControlsMode(tc)}
                      className={`py-1.5 rounded-lg text-[11px] font-bold uppercase cursor-pointer ${
                        touchControlsMode === tc
                          ? 'bg-cyan-600 text-white'
                          : 'bg-slate-950 text-slate-400 border border-slate-800'
                      }`}
                    >
                      {tc}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-[11px] text-slate-300 space-y-1">
                <p className="font-extrabold text-emerald-300">Controls Guide</p>
                {mode === 'local_2p' || mode === 'local_3p' ? (
                  <>
                    <p className="text-sky-300">
                      <strong>P1:</strong> WASD + F (Pass) G (Shoot) R (Through) T (Tackle) Q (Switch) Space (Jump) Shift (Sprint)
                    </p>
                    <p className="text-rose-300">
                      <strong>P2:</strong> Arrows + , (Pass) . (Shoot) / (Through) ; (Tackle) &apos; (Switch) ShiftR (Sprint)
                    </p>
                    {mode === 'local_3p' && (
                      <p className="text-amber-300">
                        <strong>P3:</strong> I/J/K/L + U (Pass) O (Shoot) H (Through) N (Tackle) Y (Switch) [ (Sprint)
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <p><strong>Move:</strong> WASD / Arrows (or Left Touch Joystick)</p>
                    <p><strong>Pass / Switch:</strong> Space / Q • <strong>Through:</strong> K</p>
                    <p><strong>Shoot (Hold=Power):</strong> J / Click • <strong>Tackle:</strong> L</p>
                    <p><strong>Sprint:</strong> Shift • <strong>Jump:</strong> I • <strong>Cam:</strong> C</p>
                  </>
                )}
                <p className="text-yellow-300">
                  <strong>Referee Pass:</strong> Press <strong>B</strong> (or click Ref Pass on HUD) to pass ball to either team!
                </p>
              </div>

              {!isMultiplayerMode && (
                <button
                  type="button"
                  data-testid="football-kickoff-btn"
                  data-start="true"
                  onClick={onStartOfflineMatch}
                  className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 text-slate-950 font-black text-sm shadow-xl shadow-emerald-500/25 hover:brightness-105 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Kick Off 3D Match</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: TEAM & PLAYER CUSTOMIZATION STUDIO */}
      {tab === 'customize' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
            <h3 className="text-xs font-extrabold uppercase text-slate-400">
              Original Club Kits &amp; Colors
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {ORIGINAL_FOOTBALL_TEAMS.map((preset) => {
                const locked = preset.storeItemId && !ownedStoreIds.has(preset.storeItemId);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={Boolean(locked)}
                    onClick={() =>
                      onChangeCustomization({
                        ...customization,
                        teamName: preset.name.replace(' (XP Store)', ''),
                        jerseyPattern: preset.pattern,
                        primaryColor: preset.primaryColor,
                        secondaryColor: preset.secondaryColor,
                        shortsColor: preset.shortsColor,
                        socksColor: preset.socksColor,
                      })
                    }
                    className={`p-2.5 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer ${
                      locked
                        ? 'bg-slate-950 border-slate-800 opacity-55 cursor-not-allowed'
                        : customization.primaryColor === preset.primaryColor &&
                          customization.jerseyPattern === preset.pattern
                        ? 'bg-emerald-950/60 border-emerald-400'
                        : 'bg-slate-950 border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-5 h-5 rounded-full border border-white/30 shrink-0"
                        style={{
                          background: `linear-gradient(135deg, ${preset.primaryColor} 50%, ${preset.secondaryColor} 50%)`,
                        }}
                      />
                      <span className="text-xs font-bold text-white truncate">{preset.name}</span>
                    </div>
                    {locked && <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">Team A Name</label>
                <input
                  type="text"
                  maxLength={22}
                  value={customization.teamName}
                  onChange={(e) =>
                    onChangeCustomization({ ...customization, teamName: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-bold text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">Striker Name (P1)</label>
                <input
                  type="text"
                  maxLength={16}
                  value={customization.playerName}
                  onChange={(e) =>
                    onChangeCustomization({ ...customization, playerName: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-bold text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-bold text-rose-400 mb-1">Opponent Team B</label>
                <input
                  type="text"
                  maxLength={22}
                  value={customization.teamBName || 'Solar Phoenix'}
                  onChange={(e) =>
                    onChangeCustomization({ ...customization, teamBName: e.target.value })
                  }
                  className="w-full px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-bold text-white"
                />
              </div>
              <label className="text-[11px] font-bold text-rose-300 flex flex-col gap-1">
                <span>Team B Kit</span>
                <input
                  type="color"
                  value={customization.teamBPrimaryColor || '#dc2626'}
                  onChange={(e) =>
                    onChangeCustomization({ ...customization, teamBPrimaryColor: e.target.value })
                  }
                  className="w-full h-8 rounded-lg bg-slate-950 border border-slate-800 cursor-pointer"
                />
              </label>
              <label className="text-[11px] font-bold text-amber-300 flex flex-col gap-1">
                <span>Team B Trim</span>
                <input
                  type="color"
                  value={customization.teamBSecondaryColor || '#facc15'}
                  onChange={(e) =>
                    onChangeCustomization({
                      ...customization,
                      teamBSecondaryColor: e.target.value,
                    })
                  }
                  className="w-full h-8 rounded-lg bg-slate-950 border border-slate-800 cursor-pointer"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] font-bold text-sky-300 mb-1">
                  Team A Squad Names (comma separated)
                </label>
                <input
                  type="text"
                  value={(customization.teamAPlayerNames || []).join(', ')}
                  onChange={(e) =>
                    onChangeCustomization({
                      ...customization,
                      teamAPlayerNames: e.target.value.split(',').map((s) => s.trimStart()),
                    })
                  }
                  placeholder="Striker, A. Wing, K. Verma, V. Rao..."
                  className="w-full px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-rose-300 mb-1">
                  Team B Squad Names (comma separated)
                </label>
                <input
                  type="text"
                  value={(customization.teamBPlayerNames || []).join(', ')}
                  onChange={(e) =>
                    onChangeCustomization({
                      ...customization,
                      teamBPlayerNames: e.target.value.split(',').map((s) => s.trimStart()),
                    })
                  }
                  placeholder="Ace, M. Bolt, T. Blaze, J. Shield..."
                  className="w-full px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <label className="text-[11px] font-bold text-slate-400 flex flex-col gap-1">
                <span>Jersey</span>
                <input
                  type="color"
                  value={customization.primaryColor}
                  onChange={(e) =>
                    onChangeCustomization({ ...customization, primaryColor: e.target.value })
                  }
                  className="w-full h-9 rounded-lg bg-slate-950 border border-slate-800 cursor-pointer"
                />
              </label>
              <label className="text-[11px] font-bold text-slate-400 flex flex-col gap-1">
                <span>Accent</span>
                <input
                  type="color"
                  value={customization.secondaryColor}
                  onChange={(e) =>
                    onChangeCustomization({ ...customization, secondaryColor: e.target.value })
                  }
                  className="w-full h-9 rounded-lg bg-slate-950 border border-slate-800 cursor-pointer"
                />
              </label>
              <label className="text-[11px] font-bold text-slate-400 flex flex-col gap-1">
                <span>Shorts</span>
                <input
                  type="color"
                  value={customization.shortsColor}
                  onChange={(e) =>
                    onChangeCustomization({ ...customization, shortsColor: e.target.value })
                  }
                  className="w-full h-9 rounded-lg bg-slate-950 border border-slate-800 cursor-pointer"
                />
              </label>
              <label className="text-[11px] font-bold text-slate-400 flex flex-col gap-1">
                <span>Number</span>
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={customization.jerseyNumber}
                  onChange={(e) =>
                    onChangeCustomization({
                      ...customization,
                      jerseyNumber: Math.max(1, Math.min(99, Number(e.target.value) || 10)),
                    })
                  }
                  className="w-full h-9 px-2 rounded-lg bg-slate-950 border border-slate-800 text-xs font-bold text-white"
                />
              </label>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-400 mb-1">Jersey Pattern</label>
              <div className="grid grid-cols-5 gap-1.5">
                {(['solid', 'vertical_stripes', 'hoops', 'sash', 'aurora_gradient'] as FootballJerseyPattern[]).map(
                  (pat) => (
                    <button
                      key={pat}
                      type="button"
                      onClick={() =>
                        onChangeCustomization({ ...customization, jerseyPattern: pat })
                      }
                      className={`py-1.5 px-1 rounded-lg text-[10px] font-bold capitalize cursor-pointer ${
                        customization.jerseyPattern === pat
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-950 text-slate-400 border border-slate-800'
                      }`}
                    >
                      {pat.replace('_', ' ')}
                    </button>
                  )
                )}
              </div>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
            <h3 className="text-xs font-extrabold uppercase text-slate-400">
              Boots, Hairstyle &amp; Match Ball
            </h3>

            <div>
              <label className="block text-[11px] font-bold text-slate-400 mb-1">Cleats / Boots</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {FOOTBALL_BOOTS_OPTIONS.map((b) => {
                  const locked = b.storeItemId && !ownedStoreIds.has(b.storeItemId);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      disabled={Boolean(locked)}
                      onClick={() => onChangeCustomization({ ...customization, bootsColor: b.color })}
                      className={`p-2 rounded-xl border text-left flex items-center justify-between text-[11px] font-bold cursor-pointer ${
                        locked
                          ? 'bg-slate-950 border-slate-800 opacity-55 cursor-not-allowed'
                          : customization.bootsColor === b.color
                          ? 'bg-emerald-950/60 border-emerald-400 text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-300'
                      }`}
                    >
                      <span className="truncate">{b.label}</span>
                      {locked ? (
                        <Lock className="w-3 h-3 text-amber-400 shrink-0" />
                      ) : (
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: b.color }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-400 mb-1">Hairstyle</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {FOOTBALL_HAIR_OPTIONS.map((h) => {
                  const locked = h.storeItemId && !ownedStoreIds.has(h.storeItemId);
                  return (
                    <button
                      key={h.id}
                      type="button"
                      disabled={Boolean(locked)}
                      onClick={() => onChangeCustomization({ ...customization, hairStyle: h.id })}
                      className={`p-2 rounded-xl border text-left flex items-center justify-between text-[11px] font-bold cursor-pointer ${
                        locked
                          ? 'bg-slate-950 border-slate-800 opacity-55 cursor-not-allowed'
                          : customization.hairStyle === h.id
                          ? 'bg-emerald-950/60 border-emerald-400 text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-300'
                      }`}
                    >
                      <span className="truncate">{h.label}</span>
                      {locked && <Lock className="w-3 h-3 text-amber-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-400 mb-1">3D Football Design</label>
              <div className="grid grid-cols-2 gap-1.5">
                {FOOTBALL_BALL_OPTIONS.map((ball) => {
                  const locked = ball.storeItemId && !ownedStoreIds.has(ball.storeItemId);
                  return (
                    <button
                      key={ball.id}
                      type="button"
                      disabled={Boolean(locked)}
                      onClick={() =>
                        onChangeCustomization({ ...customization, ballDesign: ball.id })
                      }
                      className={`p-2 rounded-xl border text-left flex items-center justify-between text-[11px] font-bold cursor-pointer ${
                        locked
                          ? 'bg-slate-950 border-slate-800 opacity-55 cursor-not-allowed'
                          : customization.ballDesign === ball.id
                          ? 'bg-emerald-950/60 border-emerald-400 text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-300'
                      }`}
                    >
                      <span className="truncate">{ball.label}</span>
                      {locked && <Lock className="w-3 h-3 text-amber-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <p className="text-[11px] text-amber-300/90 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Unlock extra Kits, Cleats, Hairstyles &amp; the Golden Cup Ball in the NEXORA XP Store!</span>
            </p>
          </div>
        </div>
      )}

      {/* TAB 3: MISSIONS & CHALLENGES */}
      {tab === 'missions' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-2.5">
            <h3 className="text-xs font-extrabold uppercase text-emerald-300 flex items-center gap-1.5">
              <Flame className="w-4 h-4" />
              <span>5 Daily Missions ({todayKey})</span>
            </h3>
            {dailyMissions.map((m) => {
              const cur = Math.min(m.target, missionProgress[`daily_${m.metric}_${todayKey}`] || 0);
              const done = cur >= m.target;
              return (
                <div
                  key={m.id}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white flex items-center gap-1.5">
                      <span>{m.title}</span>
                      {done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                    </p>
                    <p className="text-[11px] text-slate-400">{m.description}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[11px] font-black text-amber-300">
                      +{m.rewardXp} XP • +{m.rewardCoins} C
                    </p>
                    <p className="text-[10px] font-mono text-slate-400">
                      {cur}/{m.target}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-2.5">
            <h3 className="text-xs font-extrabold uppercase text-indigo-300 flex items-center gap-1.5">
              <Crown className="w-4 h-4" />
              <span>5 Weekly Missions ({weekKey})</span>
            </h3>
            {weeklyMissions.map((m) => {
              const cur = Math.min(m.target, missionProgress[`weekly_${m.metric}_${weekKey}`] || 0);
              const done = cur >= m.target;
              return (
                <div
                  key={m.id}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white flex items-center gap-1.5">
                      <span>{m.title}</span>
                      {done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                    </p>
                    <p className="text-[11px] text-slate-400">{m.description}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[11px] font-black text-amber-300">
                      +{m.rewardXp} XP • +{m.rewardCoins} C
                    </p>
                    <p className="text-[10px] font-mono text-slate-400">
                      {cur}/{m.target}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: LEADERBOARD & MATCH HISTORY */}
      {tab === 'ranks' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-2.5">
            <h3 className="text-xs font-extrabold uppercase text-amber-300 flex items-center gap-1.5">
              <Trophy className="w-4 h-4" />
              <span>Global Football Leaderboard</span>
            </h3>
            {leaderboard.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                Play matches while signed in to appear on the NEXORA Stadium Leaderboard.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-72 overflow-y-auto">
                {leaderboard.map((row, idx) => (
                  <div
                    key={row.uid}
                    className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-6 text-center font-black text-amber-400">#{idx + 1}</span>
                      <span className="font-bold text-white truncate">{row.name}</span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 font-mono text-[11px]">
                      <span className="text-emerald-400">{row.wins}W</span>
                      <span className="text-cyan-300">{row.goals}G</span>
                      <span className="font-black text-amber-300">{row.points} pts</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-2.5">
            <h3 className="text-xs font-extrabold uppercase text-cyan-300 flex items-center gap-1.5">
              <Shield className="w-4 h-4" />
              <span>Recent Match History</span>
            </h3>
            {history.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                No completed matches recorded yet. Kick off to log your stats!
              </p>
            ) : (
              <div className="space-y-1.5 max-h-72 overflow-y-auto">
                {history.map((h) => (
                  <div
                    key={h.id}
                    className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-white truncate">
                        {h.teamAName} {h.scoreA} – {h.scoreB} {h.teamBName}
                      </p>
                      <p className="text-[10px] text-slate-400 uppercase">
                        {h.format} • {h.mode}
                      </p>
                    </div>
                    <span
                      className={`text-[10px] font-black px-2 py-0.5 rounded ${
                        h.winnerTeam === 'A'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : h.winnerTeam === 'B'
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {h.winnerTeam === 'A' ? 'WIN' : h.winnerTeam === 'B' ? 'LOSS' : 'DRAW'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
