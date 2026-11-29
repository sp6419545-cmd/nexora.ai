export type FootballGameMode =
  | 'quick_match'
  | 'career'
  | 'tournament'
  | 'challenge'
  | 'training'
  | 'bot_match'
  | 'local_2p'
  | 'local_3p'
  | 'online'
  | 'private';

export type FootballTeamFormat = '1v1' | '2v2' | '3v3' | '5v5' | '11v11';

export type FootballDifficulty = 'easy' | 'medium' | 'hard' | 'expert';

export type FootballQuality = 'auto' | 'low' | 'medium' | 'high';

export type FootballCameraMode = 'broadcast' | 'action' | 'dynamic' | 'goal_replay';

export type FootballPlayerRole = 'gk' | 'def' | 'mid' | 'fwd';

export type FootballAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'sprint'
  | 'dribble'
  | 'pass'
  | 'through_pass'
  | 'shoot'
  | 'power_shot'
  | 'slide_tackle'
  | 'tackle'
  | 'jump'
  | 'gk_dive_left'
  | 'gk_dive_right'
  | 'gk_catch'
  | 'win_tackle'
  | 'miss_frustration'
  | 'celebrate_run'
  | 'celebrate_jump'
  | 'celebrate_team';

export type FootballHairStyle =
  | 'short_fade'
  | 'spiky'
  | 'curly_fro'
  | 'top_bun'
  | 'mohawk'
  | 'buzz';

export type FootballJerseyPattern =
  | 'solid'
  | 'vertical_stripes'
  | 'hoops'
  | 'sash'
  | 'aurora_gradient';

export type FootballBallDesign =
  | 'classic_star'
  | 'neon_pulse'
  | 'crimson_strike'
  | 'ocean_wave'
  | 'golden_cup';

export interface FootballCustomization {
  teamName: string;
  playerName: string;
  player2Name?: string;
  player3Name?: string;
  player1Team?: 'A' | 'B';
  player2Team?: 'A' | 'B';
  player3Team?: 'A' | 'B';
  teamBName?: string;
  teamBPrimaryColor?: string;
  teamBSecondaryColor?: string;
  teamAPlayerNames?: string[];
  teamBPlayerNames?: string[];
  jerseyNumber: number;
  jerseyPattern: FootballJerseyPattern;
  primaryColor: string;
  secondaryColor: string;
  shortsColor: string;
  socksColor: string;
  bootsColor: string;
  skinTone: string;
  hairStyle: FootballHairStyle;
  hairColor: string;
  ballDesign: FootballBallDesign;
}

export const DEFAULT_FOOTBALL_CUSTOMIZATION: FootballCustomization = {
  teamName: 'NEXORA STRIKERS',
  playerName: 'Striker',
  player2Name: 'Player 2',
  player3Name: 'Player 3',
  player1Team: 'A',
  player2Team: 'B',
  player3Team: 'A',
  teamBName: 'Solar Phoenix',
  teamBPrimaryColor: '#dc2626',
  teamBSecondaryColor: '#facc15',
  jerseyNumber: 10,
  jerseyPattern: 'vertical_stripes',
  primaryColor: '#2563eb',
  secondaryColor: '#38bdf8',
  shortsColor: '#0f172a',
  socksColor: '#2563eb',
  bootsColor: '#f59e0b',
  skinTone: '#d99b72',
  hairStyle: 'short_fade',
  hairColor: '#1e1b18',
  ballDesign: 'classic_star',
};

export interface FootballKitPreset {
  id: string;
  name: string;
  pattern: FootballJerseyPattern;
  primaryColor: string;
  secondaryColor: string;
  shortsColor: string;
  socksColor: string;
  storeItemId?: string;
}

export const ORIGINAL_FOOTBALL_TEAMS: FootballKitPreset[] = [
  {
    id: 'nexora_strikers',
    name: 'NEXORA Strikers',
    pattern: 'vertical_stripes',
    primaryColor: '#2563eb',
    secondaryColor: '#38bdf8',
    shortsColor: '#0f172a',
    socksColor: '#2563eb',
  },
  {
    id: 'solar_phoenix',
    name: 'Solar Phoenix',
    pattern: 'sash',
    primaryColor: '#dc2626',
    secondaryColor: '#facc15',
    shortsColor: '#1e1b18',
    socksColor: '#dc2626',
  },
  {
    id: 'emerald_vipers',
    name: 'Emerald Vipers',
    pattern: 'hoops',
    primaryColor: '#059669',
    secondaryColor: '#6ee7b7',
    shortsColor: '#064e3b',
    socksColor: '#059669',
  },
  {
    id: 'crimson_titans',
    name: 'Crimson Titans',
    pattern: 'solid',
    primaryColor: '#991b1b',
    secondaryColor: '#fca5a5',
    shortsColor: '#18181b',
    socksColor: '#991b1b',
  },
  {
    id: 'obsidian_wolves',
    name: 'Obsidian Wolves',
    pattern: 'sash',
    primaryColor: '#1e293b',
    secondaryColor: '#a855f7',
    shortsColor: '#09090b',
    socksColor: '#7e22ce',
  },
  {
    id: 'cyber_aurora',
    name: 'Aurora Legends (XP Store)',
    pattern: 'aurora_gradient',
    primaryColor: '#0ea5e9',
    secondaryColor: '#f43f5e',
    shortsColor: '#09090b',
    socksColor: '#0ea5e9',
    storeItemId: 'reward_football_kit_aurora',
  },
];

export const FOOTBALL_BOOTS_OPTIONS = [
  { id: 'amber_spark', label: 'Amber Spark', color: '#f59e0b' },
  { id: 'cyber_cyan', label: 'Cyber Cyan', color: '#06b6d4' },
  { id: 'crimson_blade', label: 'Crimson Blade', color: '#ef4444' },
  { id: 'arctic_white', label: 'Arctic White', color: '#f8fafc' },
  {
    id: 'nitro_gold',
    label: 'Nitro Gold (XP Store)',
    color: '#fbbf24',
    storeItemId: 'reward_football_boots_nitro',
  },
];

export const FOOTBALL_BALL_OPTIONS: Array<{
  id: FootballBallDesign;
  label: string;
  storeItemId?: string;
}> = [
  { id: 'classic_star', label: 'Classic Match Ball' },
  { id: 'neon_pulse', label: 'Neon Pulse Sphere' },
  { id: 'crimson_strike', label: 'Crimson Strike Pro' },
  { id: 'ocean_wave', label: 'Oceanic Wave Match' },
  {
    id: 'golden_cup',
    label: 'Golden Cup Edition (XP Store)',
    storeItemId: 'reward_football_ball_goldcup',
  },
];

export const FOOTBALL_HAIR_OPTIONS: Array<{
  id: FootballHairStyle;
  label: string;
  storeItemId?: string;
}> = [
  { id: 'short_fade', label: 'Short Taper' },
  { id: 'spiky', label: 'Spiky Crest' },
  { id: 'curly_fro', label: 'Curly Volume' },
  { id: 'top_bun', label: 'Striker Top Knot' },
  { id: 'buzz', label: 'Clean Buzz' },
  {
    id: 'mohawk',
    label: 'Flame Mohawk (XP Store)',
    storeItemId: 'reward_football_hair_flame',
  },
];

export interface FootballPitchSpec {
  format: FootballTeamFormat;
  playersPerTeam: number;
  length: number; // Z from -length/2 to +length/2
  width: number;  // X from -width/2 to +width/2
  goalWidth: number;
  goalHeight: number;
  goalDepth: number;
  penaltyBoxDepth: number;
  penaltyBoxWidth: number;
  centerCircleRadius: number;
}

export const PITCH_SPECS: Record<FootballTeamFormat, FootballPitchSpec> = {
  '1v1': {
    format: '1v1',
    playersPerTeam: 1,
    length: 28,
    width: 17,
    goalWidth: 5.0,
    goalHeight: 2.2,
    goalDepth: 1.8,
    penaltyBoxDepth: 5.2,
    penaltyBoxWidth: 9.2,
    centerCircleRadius: 3.0,
  },
  '2v2': {
    format: '2v2',
    playersPerTeam: 2,
    length: 34,
    width: 21,
    goalWidth: 5.6,
    goalHeight: 2.3,
    goalDepth: 2.0,
    penaltyBoxDepth: 6.0,
    penaltyBoxWidth: 11.0,
    centerCircleRadius: 3.5,
  },
  '3v3': {
    format: '3v3',
    playersPerTeam: 3,
    length: 42,
    width: 26,
    goalWidth: 6.2,
    goalHeight: 2.4,
    goalDepth: 2.2,
    penaltyBoxDepth: 7.2,
    penaltyBoxWidth: 13.0,
    centerCircleRadius: 4.0,
  },
  '5v5': {
    format: '5v5',
    playersPerTeam: 5,
    length: 52,
    width: 32,
    goalWidth: 7.0,
    goalHeight: 2.55,
    goalDepth: 2.4,
    penaltyBoxDepth: 8.6,
    penaltyBoxWidth: 15.5,
    centerCircleRadius: 4.8,
  },
  '11v11': {
    format: '11v11',
    playersPerTeam: 11,
    length: 84,
    width: 52,
    goalWidth: 7.4,
    goalHeight: 2.65,
    goalDepth: 2.5,
    penaltyBoxDepth: 11.5,
    penaltyBoxWidth: 21.0,
    centerCircleRadius: 7.0,
  },
};

export interface DifficultyTuning {
  botSpeedScale: number;
  reactionSec: number;
  passAccuracy: number;
  shotPower: number;
  tackleRange: number;
  gkReflex: number;
  pressAggression: number;
}

export const DIFFICULTY_TUNING: Record<FootballDifficulty, DifficultyTuning> = {
  easy: {
    botSpeedScale: 0.74,
    reactionSec: 0.42,
    passAccuracy: 0.72,
    shotPower: 14.5,
    tackleRange: 1.35,
    gkReflex: 0.56,
    pressAggression: 0.45,
  },
  medium: {
    botSpeedScale: 0.89,
    reactionSec: 0.24,
    passAccuracy: 0.84,
    shotPower: 17.5,
    tackleRange: 1.65,
    gkReflex: 0.74,
    pressAggression: 0.68,
  },
  hard: {
    botSpeedScale: 1.0,
    reactionSec: 0.14,
    passAccuracy: 0.92,
    shotPower: 20.5,
    tackleRange: 1.9,
    gkReflex: 0.88,
    pressAggression: 0.85,
  },
  expert: {
    botSpeedScale: 1.08,
    reactionSec: 0.08,
    passAccuracy: 0.97,
    shotPower: 22.8,
    tackleRange: 2.1,
    gkReflex: 0.96,
    pressAggression: 0.95,
  },
};

export interface FootballBallState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spinX: number;
  spinZ: number;
  radius: number;
  lastTouchTeam: 'A' | 'B' | null;
  lastTouchPlayerId: string | null;
  lastTouchName: string | null;
  lastTouchDistFromGoal: number;
  passChainTeam: 'A' | 'B' | null;
  passChainCount: number;
}

export interface FootballPlayerState {
  id: string;
  team: 'A' | 'B';
  slotIndex: number;
  role: FootballPlayerRole;
  name: string;
  number: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  homeX: number;
  homeZ: number;
  stamina: number;
  hasBall: boolean;
  kickCooldown: number;
  tackleCooldown: number;
  stunTimer: number;
  animState: FootballAnimState;
  animTimer: number;
  celebrateStyle: 'airplane_run' | 'sky_jump' | 'team_huddle';
  controlSlot: 'p1' | 'p2' | 'p3' | 'ai';
  aiThinkTimer: number;
  slideVx: number;
  slideVz: number;
}

export interface FootballRefereeState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  animState: FootballAnimState;
  animTimer: number;
  hasBall: boolean;
  passCooldown: number;
  stallTimer: number;
  nextPreferredTeam: 'A' | 'B';
  lastRecipientName: string;
  lastRecipientTeam: 'A' | 'B' | null;
  announcement: string;
  announcementTimer: number;
}

export interface FootballInputState {
  moveX: number; // -1 (left) to +1 (right)
  moveZ: number; // -1 (toward -Z) to +1 (toward +Z)
  sprint: boolean;
  passPressed: boolean;
  throughPressed: boolean;
  shootHeld: boolean;
  shootReleased: boolean;
  shootChargeRatio: number; // 0..1
  tacklePressed: boolean;
  jumpPressed: boolean;
  switchPressed: boolean;
}

export const EMPTY_FOOTBALL_INPUT: FootballInputState = {
  moveX: 0,
  moveZ: 0,
  sprint: false,
  passPressed: false,
  throughPressed: false,
  shootHeld: false,
  shootReleased: false,
  shootChargeRatio: 0,
  tacklePressed: false,
  jumpPressed: false,
  switchPressed: false,
};

export type FootballMatchPhase =
  | 'kickoff_ready'
  | 'playing'
  | 'goal_celebration'
  | 'restart_pause'
  | 'halftime'
  | 'paused'
  | 'fulltime';

export type FootballSimEventType =
  | 'kick'
  | 'power_kick'
  | 'pass'
  | 'post_hit'
  | 'net_swish'
  | 'tackle'
  | 'slide'
  | 'foul'
  | 'offside'
  | 'jump'
  | 'gk_save'
  | 'whistle_kickoff'
  | 'whistle_halftime'
  | 'whistle_fulltime'
  | 'goal'
  | 'miss_chance'
  | 'out_of_bounds'
  | 'referee_pass';

export interface FootballSimEvent {
  type: FootballSimEventType;
  x: number;
  y: number;
  z: number;
  team?: 'A' | 'B';
  playerName?: string;
  intensity?: number;
}

export interface FootballMatchStats {
  teamAGoals: number;
  teamBGoals: number;
  teamAShots: number;
  teamBShots: number;
  teamAPasses: number;
  teamBPasses: number;
  teamATackles: number;
  teamBTackles: number;
  teamALongGoalCount: number;
  teamAPowerGoalCount: number;
  teamAPassChainGoalCount: number;
  teamACleanSheet: boolean;
  firstGoalTimeSec: number | null;
  trailedBeforeWinning: boolean;
  goalScorers: Array<{ team: 'A' | 'B'; name: string; minuteSec: number; isPower: boolean; distM: number }>;
}

export interface FootballMatchState {
  mode: FootballGameMode;
  format: FootballTeamFormat;
  difficulty: FootballDifficulty;
  challengeId?: string;
  pitch: FootballPitchSpec;
  phase: FootballMatchPhase;
  phaseTimer: number;
  restartLabel: string;
  restartSpotX: number;
  restartSpotZ: number;
  restartTeam: 'A' | 'B';
  matchDurationSec: number;
  elapsedSec: number;
  remainingSec: number;
  period: 1 | 2;
  halfTimeTriggered: boolean;
  scoreA: number;
  scoreB: number;
  teamAName: string;
  teamBName: string;
  teamAColor: string;
  teamBColor: string;
  activeP1Id: string;
  activeP2Id: string | null;
  activeP3Id: string | null;
  referee: FootballRefereeState;
  offsideTrack?: {
    team: 'A' | 'B';
    offsidePlayerIds: string[];
  } | null;
  ball: FootballBallState;
  players: FootballPlayerState[];
  lastGoalTeam: 'A' | 'B' | null;
  lastScorerName: string;
  trainingTargetsHit: number;
  trainingTargetX: number;
  trainingTargetZ: number;
  stats: FootballMatchStats;
}

export interface FootballMissionDef {
  id: string;
  cadence: 'daily' | 'weekly' | 'special';
  title: string;
  description: string;
  metric:
    | 'goals'
    | 'passes'
    | 'wins'
    | 'tackles'
    | 'long_goals'
    | 'tournaments'
    | 'challenges'
    | 'special_30s'
    | 'special_clean_sheet'
    | 'special_power_goal'
    | 'special_comeback'
    | 'special_pass_chain'
    | 'special_expert_win';
  target: number;
  rewardXp: number;
  rewardCoins: number;
}

export function getFootballDailyMissions(dateKey: string): FootballMissionDef[] {
  return [
    {
      id: `fb_daily_goals3_${dateKey}`,
      cadence: 'daily',
      title: 'Hat-Trick Finisher',
      description: 'Score 3 goals across 3D Mini Football matches today.',
      metric: 'goals',
      target: 3,
      rewardXp: 45,
      rewardCoins: 60,
    },
    {
      id: `fb_daily_passes5_${dateKey}`,
      cadence: 'daily',
      title: 'Tiki-Taka Playmaker',
      description: 'Complete 5 accurate team passes today.',
      metric: 'passes',
      target: 5,
      rewardXp: 35,
      rewardCoins: 45,
    },
    {
      id: `fb_daily_win1_${dateKey}`,
      cadence: 'daily',
      title: 'Matchday Victor',
      description: 'Win 1 match in any competitive Football mode.',
      metric: 'wins',
      target: 1,
      rewardXp: 40,
      rewardCoins: 55,
    },
    {
      id: `fb_daily_tackles3_${dateKey}`,
      cadence: 'daily',
      title: 'Iron Ball Winner',
      description: 'Execute 3 clean tackles to win possession.',
      metric: 'tackles',
      target: 3,
      rewardXp: 35,
      rewardCoins: 45,
    },
    {
      id: `fb_daily_longgoal_${dateKey}`,
      cadence: 'daily',
      title: 'Long-Range Screamer',
      description: 'Score a long-distance goal (12m+ from goal).',
      metric: 'long_goals',
      target: 1,
      rewardXp: 50,
      rewardCoins: 70,
    },
  ];
}

export function getFootballWeeklyMissions(weekKey: string): FootballMissionDef[] {
  return [
    {
      id: `fb_weekly_wins10_${weekKey}`,
      cadence: 'weekly',
      title: 'Season Dominator',
      description: 'Win 10 3D Mini Football matches this week.',
      metric: 'wins',
      target: 10,
      rewardXp: 140,
      rewardCoins: 200,
    },
    {
      id: `fb_weekly_goals20_${weekKey}`,
      cadence: 'weekly',
      title: 'Golden Boot Hunter',
      description: 'Score 20 total goals this week.',
      metric: 'goals',
      target: 20,
      rewardXp: 130,
      rewardCoins: 185,
    },
    {
      id: `fb_weekly_passes50_${weekKey}`,
      cadence: 'weekly',
      title: 'Midfield Maestro',
      description: 'Complete 50 crisp passes this week.',
      metric: 'passes',
      target: 50,
      rewardXp: 120,
      rewardCoins: 165,
    },
    {
      id: `fb_weekly_tourney_${weekKey}`,
      cadence: 'weekly',
      title: 'Cup Champion',
      description: 'Win a NEXORA Knockout Tournament.',
      metric: 'tournaments',
      target: 1,
      rewardXp: 150,
      rewardCoins: 220,
    },
    {
      id: `fb_weekly_challenges_${weekKey}`,
      cadence: 'weekly',
      title: 'Special Ops Striker',
      description: 'Complete 3 Special Challenges this week.',
      metric: 'challenges',
      target: 3,
      rewardXp: 135,
      rewardCoins: 190,
    },
  ];
}

export const FOOTBALL_SPECIAL_CHALLENGES: Array<
  FootballMissionDef & {
    difficulty: FootballDifficulty;
    format: FootballTeamFormat;
    durationSec: number;
    startScoreA?: number;
    startScoreB?: number;
  }
> = [
  {
    id: 'challenge_blitz_30s',
    cadence: 'special',
    title: '1. Blitz Strike (30s)',
    description: 'Score at least 1 goal within the first 30 seconds against Medium Bots.',
    metric: 'special_30s',
    target: 1,
    rewardXp: 65,
    rewardCoins: 90,
    difficulty: 'medium',
    format: '2v2',
    durationSec: 60,
  },
  {
    id: 'challenge_clean_sheet',
    cadence: 'special',
    title: '2. Fortress Clean Sheet',
    description: 'Win a 3v3 match without conceding a single goal.',
    metric: 'special_clean_sheet',
    target: 1,
    rewardXp: 75,
    rewardCoins: 105,
    difficulty: 'medium',
    format: '3v3',
    durationSec: 75,
  },
  {
    id: 'challenge_power_cannon',
    cadence: 'special',
    title: '3. Power Shot Cannon',
    description: 'Score a charged Power Shot goal against Hard Bots.',
    metric: 'special_power_goal',
    target: 1,
    rewardXp: 85,
    rewardCoins: 120,
    difficulty: 'hard',
    format: '2v2',
    durationSec: 75,
  },
  {
    id: 'challenge_comeback_kings',
    cadence: 'special',
    title: '4. Comeback Kings',
    description: 'Start 0-2 behind and win the match before full-time!',
    metric: 'special_comeback',
    target: 1,
    rewardXp: 100,
    rewardCoins: 145,
    difficulty: 'hard',
    format: '3v3',
    durationSec: 90,
    startScoreA: 0,
    startScoreB: 2,
  },
  {
    id: 'challenge_pass_symphony',
    cadence: 'special',
    title: '5. Team Passing Symphony',
    description: 'Chain 3+ consecutive team passes directly before scoring a goal.',
    metric: 'special_pass_chain',
    target: 1,
    rewardXp: 110,
    rewardCoins: 155,
    difficulty: 'hard',
    format: '3v3',
    durationSec: 90,
  },
  {
    id: 'challenge_expert_slayer',
    cadence: 'special',
    title: '6. Defeat Expert Titans',
    description: 'Beat Expert difficulty bots in a full 5v5 stadium clash.',
    metric: 'special_expert_win',
    target: 1,
    rewardXp: 135,
    rewardCoins: 195,
    difficulty: 'expert',
    format: '5v5',
    durationSec: 105,
  },
];

export interface TournamentMatchNode {
  id: string;
  round: 'QF' | 'SF' | 'FINAL';
  homeName: string;
  awayName: string;
  homeScore: number | null;
  awayScore: number | null;
  winnerName: string | null;
  isPlayerMatch: boolean;
}

export function createTournamentBracket(playerTeamName: string): TournamentMatchNode[] {
  const aiNames = [
    'Solar Phoenix',
    'Emerald Vipers',
    'Crimson Titans',
    'Obsidian Wolves',
    'Apex Thunder',
    'Glacier Falcons',
    'Metro Rockets',
  ];
  return [
    {
      id: 'qf_1',
      round: 'QF',
      homeName: playerTeamName || 'NEXORA Strikers',
      awayName: aiNames[0],
      homeScore: null,
      awayScore: null,
      winnerName: null,
      isPlayerMatch: true,
    },
    {
      id: 'qf_2',
      round: 'QF',
      homeName: aiNames[1],
      awayName: aiNames[2],
      homeScore: null,
      awayScore: null,
      winnerName: null,
      isPlayerMatch: false,
    },
    {
      id: 'qf_3',
      round: 'QF',
      homeName: aiNames[3],
      awayName: aiNames[4],
      homeScore: null,
      awayScore: null,
      winnerName: null,
      isPlayerMatch: false,
    },
    {
      id: 'qf_4',
      round: 'QF',
      homeName: aiNames[5],
      awayName: aiNames[6],
      homeScore: null,
      awayScore: null,
      winnerName: null,
      isPlayerMatch: false,
    },
    {
      id: 'sf_1',
      round: 'SF',
      homeName: 'TBD (QF1)',
      awayName: 'TBD (QF2)',
      homeScore: null,
      awayScore: null,
      winnerName: null,
      isPlayerMatch: false,
    },
    {
      id: 'sf_2',
      round: 'SF',
      homeName: 'TBD (QF3)',
      awayName: 'TBD (QF4)',
      homeScore: null,
      awayScore: null,
      winnerName: null,
      isPlayerMatch: false,
    },
    {
      id: 'final',
      round: 'FINAL',
      homeName: 'TBD (SF1)',
      awayName: 'TBD (SF2)',
      homeScore: null,
      awayScore: null,
      winnerName: null,
      isPlayerMatch: false,
    },
  ];
}

export function advanceTournamentBracket(
  bracket: TournamentMatchNode[],
  playerRound: 'QF' | 'SF' | 'FINAL',
  playerScore: number,
  opponentScore: number,
  playerTeamName: string
): {
  nextBracket: TournamentMatchNode[];
  nextRound: 'QF' | 'SF' | 'FINAL' | 'CHAMPION' | 'ELIMINATED';
} {
  const next = bracket.map((m) => ({ ...m }));
  const won = playerScore > opponentScore;
  const activeId = playerRound === 'QF' ? 'qf_1' : playerRound === 'SF' ? 'sf_1' : 'final';
  const targetMatch = next.find((m) => m.id === activeId);
  if (targetMatch) {
    targetMatch.homeScore = playerScore;
    targetMatch.awayScore = opponentScore;
    targetMatch.winnerName = won ? targetMatch.homeName : targetMatch.awayName;
  }

  // Simulate sibling AI matches cleanly
  const simulateAiNode = (node: TournamentMatchNode) => {
    if (node.winnerName || node.homeName.startsWith('TBD') || node.awayName.startsWith('TBD')) return;
    const h = 1 + (node.homeName.length % 3);
    const a = (node.awayName.length % 3);
    const finalH = h === a ? h + 1 : h;
    node.homeScore = finalH;
    node.awayScore = a;
    node.winnerName = finalH > a ? node.homeName : node.awayName;
  };

  if (playerRound === 'QF') {
    simulateAiNode(next[1]);
    simulateAiNode(next[2]);
    simulateAiNode(next[3]);
    next[4].homeName = next[0].winnerName || playerTeamName;
    next[4].awayName = next[1].winnerName || 'Emerald Vipers';
    next[4].isPlayerMatch = won;
    next[5].homeName = next[2].winnerName || 'Obsidian Wolves';
    next[5].awayName = next[3].winnerName || 'Glacier Falcons';
    return { nextBracket: next, nextRound: won ? 'SF' : 'ELIMINATED' };
  }

  if (playerRound === 'SF') {
    simulateAiNode(next[5]);
    next[6].homeName = next[4].winnerName || playerTeamName;
    next[6].awayName = next[5].winnerName || 'Obsidian Wolves';
    next[6].isPlayerMatch = won;
    return { nextBracket: next, nextRound: won ? 'FINAL' : 'ELIMINATED' };
  }

  return { nextBracket: next, nextRound: won ? 'CHAMPION' : 'ELIMINATED' };
}

function getFormationOffsets(
  format: FootballTeamFormat,
  team: 'A' | 'B',
  pitch: FootballPitchSpec
): Array<{ role: FootballPlayerRole; x: number; z: number; number: number }> {
  const dir = team === 'A' ? -1 : 1; // Team A starts on -Z side, attacks +Z
  const halfL = pitch.length / 2;
  const halfW = pitch.width / 2;

  if (format === '1v1') {
    return [{ role: 'fwd', x: 0, z: dir * halfL * 0.34, number: 10 }];
  }
  if (format === '2v2') {
    return [
      { role: 'fwd', x: 0, z: dir * halfL * 0.24, number: 10 },
      { role: 'gk', x: 0, z: dir * (halfL - 1.75), number: 1 },
    ];
  }
  if (format === '3v3') {
    return [
      { role: 'fwd', x: team === 'A' ? 2.4 : -2.4, z: dir * halfL * 0.2, number: 9 },
      { role: 'mid', x: team === 'A' ? -2.8 : 2.8, z: dir * halfL * 0.44, number: 8 },
      { role: 'gk', x: 0, z: dir * (halfL - 1.85), number: 1 },
    ];
  }
  if (format === '5v5') {
    return [
      { role: 'fwd', x: 0, z: dir * halfL * 0.17, number: 9 },
      { role: 'mid', x: -halfW * 0.44, z: dir * halfL * 0.36, number: 10 },
      { role: 'mid', x: halfW * 0.44, z: dir * halfL * 0.36, number: 7 },
      { role: 'def', x: 0, z: dir * halfL * 0.63, number: 4 },
      { role: 'gk', x: 0, z: dir * (halfL - 1.9), number: 1 },
    ];
  }
  // 11v11 Full 4-3-3 Formation
  const mirror = team === 'A' ? 1 : -1;
  return [
    { role: 'fwd', x: 0, z: dir * halfL * 0.12, number: 9 }, // ST (Active P1/P2)
    { role: 'fwd', x: -halfW * 0.56 * mirror, z: dir * halfL * 0.18, number: 11 }, // LW
    { role: 'fwd', x: halfW * 0.56 * mirror, z: dir * halfL * 0.18, number: 7 }, // RW
    { role: 'mid', x: 0, z: dir * halfL * 0.34, number: 10 }, // CAM/CM
    { role: 'mid', x: -halfW * 0.42 * mirror, z: dir * halfL * 0.40, number: 8 }, // LCM
    { role: 'mid', x: halfW * 0.42 * mirror, z: dir * halfL * 0.40, number: 6 }, // RCM
    { role: 'def', x: -halfW * 0.68 * mirror, z: dir * halfL * 0.62, number: 3 }, // LB
    { role: 'def', x: -halfW * 0.24 * mirror, z: dir * halfL * 0.68, number: 4 }, // LCB
    { role: 'def', x: halfW * 0.24 * mirror, z: dir * halfL * 0.68, number: 5 }, // RCB
    { role: 'def', x: halfW * 0.68 * mirror, z: dir * halfL * 0.62, number: 2 }, // RB
    { role: 'gk', x: 0, z: dir * (halfL - 2.0), number: 1 }, // GK
  ];
}

export function resetPositionsForKickoff(state: FootballMatchState, kickoffTeam: 'A' | 'B' = 'A'): void {
  state.ball.x = 0;
  state.ball.y = state.ball.radius;
  state.ball.z = 0;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  state.ball.spinX = 0;
  state.ball.spinZ = 0;
  state.ball.passChainTeam = null;
  state.ball.passChainCount = 0;

  for (const p of state.players) {
    p.x = p.homeX;
    p.z = p.homeZ;
    p.y = 0;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    p.hasBall = false;
    p.stunTimer = 0;
    p.kickCooldown = 0;
    p.tackleCooldown = 0;
    p.animState = 'idle';
    p.animTimer = 0;
    p.yaw = p.team === 'A' ? 0 : Math.PI;
    if (p.role !== 'gk' && p.slotIndex === 0) {
      p.x = 0;
      p.z = p.team === kickoffTeam ? (p.team === 'A' ? -1.4 : 1.4) : p.homeZ;
    }
  }
  if (state.referee) {
    state.referee.x = -3.8;
    state.referee.y = 0;
    state.referee.z = 0;
    state.referee.vx = 0;
    state.referee.vz = 0;
    state.referee.yaw = Math.PI / 2;
    state.referee.animState = 'idle';
    state.referee.animTimer = 0;
    state.referee.hasBall = false;
    state.referee.stallTimer = 0;
  }
}

export function createFootballMatchState(params: {
  mode: FootballGameMode;
  format: FootballTeamFormat;
  difficulty: FootballDifficulty;
  playerName?: string;
  player2Name?: string;
  player3Name?: string;
  player1Team?: 'A' | 'B';
  player2Team?: 'A' | 'B';
  player3Team?: 'A' | 'B';
  teamAName?: string;
  teamBName?: string;
  teamAColor?: string;
  teamBColor?: string;
  teamAPlayerNames?: string[];
  teamBPlayerNames?: string[];
  matchDurationSec?: number;
  challengeId?: string;
  startScoreA?: number;
  startScoreB?: number;
}): FootballMatchState {
  const format = params.format;
  const pitch = PITCH_SPECS[format];
  const durationSec = Math.max(30, Math.min(300, params.matchDurationSec ?? 90));
  const teamAName = (params.teamAName || 'NEXORA Strikers').slice(0, 24);
  const teamBName = (params.teamBName || 'Solar Phoenix').slice(0, 24);
  const teamAColor = params.teamAColor || '#2563eb';
  const teamBColor = params.teamBColor || '#dc2626';

  const offsetsA = getFormationOffsets(format, 'A', pitch);
  const offsetsB = getFormationOffsets(format, 'B', pitch);

  const players: FootballPlayerState[] = [];
  const celebrateStyles: Array<'airplane_run' | 'sky_jump' | 'team_huddle'> = [
    'airplane_run',
    'sky_jump',
    'team_huddle',
  ];

  const defaultANames = [
    'Striker',
    'A. Wing',
    'K. Verma',
    'V. Rao',
    'D. Roy',
    'S. Nair',
    'R. Das',
    'P. Kulkarni',
    'M. Iyer',
    'T. Bose',
    'NX Keeper',
  ];
  const defaultBNames = [
    'Ace',
    'M. Bolt',
    'T. Blaze',
    'J. Shield',
    'C. Silva',
    'L. Vance',
    'H. Sterling',
    'N. Cole',
    'E. Park',
    'D. Costa',
    'Opp Keeper',
  ];

  const aNames = defaultANames.map((n, i) => {
    const custom = params.teamAPlayerNames?.[i]?.trim();
    return custom ? custom.slice(0, 18) : n;
  });
  const bNames = defaultBNames.map((n, i) => {
    const custom = params.teamBPlayerNames?.[i]?.trim();
    return custom ? custom.slice(0, 18) : n;
  });

  offsetsA.forEach((off, idx) => {
    players.push({
      id: `A_${idx}`,
      team: 'A',
      slotIndex: idx,
      role: off.role,
      name: off.role === 'gk' ? params.teamAPlayerNames?.[idx]?.trim() || 'NX Keeper' : aNames[idx % aNames.length],
      number: off.number,
      x: off.x,
      y: 0,
      z: off.z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      homeX: off.x,
      homeZ: off.z,
      stamina: 100,
      hasBall: false,
      kickCooldown: 0,
      tackleCooldown: 0,
      stunTimer: 0,
      animState: 'idle',
      animTimer: 0,
      celebrateStyle: celebrateStyles[idx % celebrateStyles.length],
      controlSlot: 'ai',
      aiThinkTimer: idx * 0.05,
      slideVx: 0,
      slideVz: 0,
    });
  });

  if (params.mode !== 'training') {
    offsetsB.forEach((off, idx) => {
      players.push({
        id: `B_${idx}`,
        team: 'B',
        slotIndex: idx,
        role: off.role,
        name: off.role === 'gk' ? params.teamBPlayerNames?.[idx]?.trim() || 'Opp Keeper' : bNames[idx % bNames.length],
        number: off.number,
        x: off.x,
        y: 0,
        z: off.z,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: Math.PI,
        homeX: off.x,
        homeZ: off.z,
        stamina: 100,
        hasBall: false,
        kickCooldown: 0,
        tackleCooldown: 0,
        stunTimer: 0,
        animState: 'idle',
        animTimer: 0,
        celebrateStyle: celebrateStyles[(idx + 1) % celebrateStyles.length],
        controlSlot: 'ai',
        aiThinkTimer: idx * 0.05,
        slideVx: 0,
        slideVz: 0,
      });
    });
  } else {
    // Training GK target guardian
    players.push({
      id: 'B_gk',
      team: 'B',
      slotIndex: 0,
      role: 'gk',
      name: 'Training Keeper',
      number: 1,
      x: 0,
      y: 0,
      z: pitch.length / 2 - 1.65,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: Math.PI,
      homeX: 0,
      homeZ: pitch.length / 2 - 1.65,
      stamina: 100,
      hasBall: false,
      kickCooldown: 0,
      tackleCooldown: 0,
      stunTimer: 0,
      animState: 'idle',
      animTimer: 0,
      celebrateStyle: 'sky_jump',
      controlSlot: 'ai',
      aiThinkTimer: 0,
      slideVx: 0,
      slideVz: 0,
    });
  }

  // Assign human control slots to players on their chosen teams & apply custom names
  const assignHumanSlot = (
    slot: 'p1' | 'p2' | 'p3',
    preferredTeam: 'A' | 'B',
    customName?: string
  ): string | null => {
    const pick = (team: 'A' | 'B') =>
      players.find((p) => p.team === team && p.controlSlot === 'ai' && p.role !== 'gk') ||
      players.find((p) => p.team === team && p.controlSlot === 'ai') ||
      players.find((p) => p.controlSlot === 'ai' && p.role !== 'gk');
    const chosen = pick(preferredTeam) || pick(preferredTeam === 'A' ? 'B' : 'A');
    if (!chosen) return null;
    chosen.controlSlot = slot;
    if (customName && customName.trim()) {
      chosen.name = customName.trim().slice(0, 18);
    }
    return chosen.id;
  };

  const p1Team: 'A' | 'B' = params.mode === 'training' ? 'A' : params.player1Team || 'A';
  const activeP1Id = assignHumanSlot('p1', p1Team, params.playerName || 'Striker') || 'A_0';

  let activeP2Id: string | null = null;
  if (params.mode === 'local_2p' || params.mode === 'local_3p') {
    const p2Team: 'A' | 'B' = params.player2Team || 'B';
    activeP2Id = assignHumanSlot('p2', p2Team, params.player2Name || 'Player 2');
  }

  let activeP3Id: string | null = null;
  if (params.mode === 'local_3p') {
    const p3Team: 'A' | 'B' = params.player3Team || 'A';
    activeP3Id = assignHumanSlot('p3', p3Team, params.player3Name || 'Player 3');
  }

  const startScoreA = params.startScoreA ?? 0;
  const startScoreB = params.startScoreB ?? 0;

  const state: FootballMatchState = {
    mode: params.mode,
    format,
    difficulty: params.difficulty,
    challengeId: params.challengeId,
    pitch,
    phase: 'playing',
    phaseTimer: 0,
    restartLabel: '',
    restartSpotX: 0,
    restartSpotZ: 0,
    restartTeam: 'A',
    matchDurationSec: durationSec,
    elapsedSec: 0,
    remainingSec: durationSec,
    period: 1,
    halfTimeTriggered: false,
    scoreA: startScoreA,
    scoreB: startScoreB,
    teamAName,
    teamBName,
    teamAColor,
    teamBColor,
    activeP1Id,
    activeP2Id,
    activeP3Id,
    referee: {
      x: -3.8,
      y: 0,
      z: 0,
      vx: 0,
      vz: 0,
      yaw: Math.PI / 2,
      animState: 'idle',
      animTimer: 0,
      hasBall: false,
      passCooldown: 0,
      stallTimer: 0,
      nextPreferredTeam: 'A',
      lastRecipientName: '',
      lastRecipientTeam: null,
      announcement: '',
      announcementTimer: 0,
    },
    offsideTrack: null,
    ball: {
      x: 0,
      y: 0.28,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      spinX: 0,
      spinZ: 0,
      radius: 0.28,
      lastTouchTeam: null,
      lastTouchPlayerId: null,
      lastTouchName: null,
      lastTouchDistFromGoal: 0,
      passChainTeam: null,
      passChainCount: 0,
    },
    players,
    lastGoalTeam: null,
    lastScorerName: '',
    trainingTargetsHit: 0,
    trainingTargetX: 1.8,
    trainingTargetZ: pitch.length / 2 - 0.1,
    stats: {
      teamAGoals: startScoreA,
      teamBGoals: startScoreB,
      teamAShots: 0,
      teamBShots: 0,
      teamAPasses: 0,
      teamBPasses: 0,
      teamATackles: 0,
      teamBTackles: 0,
      teamALongGoalCount: 0,
      teamAPowerGoalCount: 0,
      teamAPassChainGoalCount: 0,
      teamACleanSheet: startScoreB === 0,
      firstGoalTimeSec: null,
      trailedBeforeWinning: startScoreB > startScoreA,
      goalScorers: [],
    },
  };

  resetPositionsForKickoff(state, 'A');
  return state;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function dist2D(ax: number, az: number, bx: number, bz: number): number {
  const dx = ax - bx;
  const dz = az - bz;
  return Math.hypot(dx, dz);
}

function normalize2D(x: number, z: number): { x: number; z: number; len: number } {
  const len = Math.hypot(x, z);
  if (len < 1e-5) return { x: 0, z: 0, len: 0 };
  return { x: x / len, z: z / len, len };
}

function switchActivePlayerForSlot(
  state: FootballMatchState,
  slot: 'p1' | 'p2' | 'p3'
): void {
  const currentId =
    slot === 'p1' ? state.activeP1Id : slot === 'p2' ? state.activeP2Id : state.activeP3Id;
  const currentPlayer = state.players.find((p) => p.id === currentId);
  const team: 'A' | 'B' = currentPlayer?.team || (slot === 'p2' ? 'B' : 'A');
  const candidates = state.players.filter(
    (p) => p.team === team && p.role !== 'gk' && (p.controlSlot === 'ai' || p.id === currentId)
  );
  if (candidates.length <= 1) return;

  let best = candidates[0];
  let bestDist = Infinity;

  for (const c of candidates) {
    const d = dist2D(c.x, c.z, state.ball.x, state.ball.z);
    if (c.id !== currentId && d < bestDist) {
      bestDist = d;
      best = c;
    }
  }
  if (!best || best.id === currentId) return;

  if (currentPlayer) currentPlayer.controlSlot = 'ai';
  best.controlSlot = slot;
  if (slot === 'p1') state.activeP1Id = best.id;
  else if (slot === 'p2') state.activeP2Id = best.id;
  else state.activeP3Id = best.id;
}

export function triggerRefereePass(
  state: FootballMatchState,
  preferredTeam: 'A' | 'B' | 'alternate' = 'alternate',
  events: FootballSimEvent[] = []
): { recipientName: string; team: 'A' | 'B' } | null {
  if (state.phase === 'paused' || state.phase === 'fulltime') return null;

  const targetTeam: 'A' | 'B' =
    state.mode === 'training'
      ? 'A'
      : preferredTeam === 'alternate'
      ? state.referee.nextPreferredTeam
      : preferredTeam;

  // Pick a recipient on targetTeam (prefer human-controlled or forward/midfielder outfielders)
  const outfield = state.players.filter((p) => p.team === targetTeam && p.role !== 'gk');
  const pool = outfield.length > 0 ? outfield : state.players.filter((p) => p.team === targetTeam);
  if (pool.length === 0) return null;

  pool.sort((a, b) => {
    const aHuman = a.controlSlot !== 'ai' ? 1 : 0;
    const bHuman = b.controlSlot !== 'ai' ? 1 : 0;
    if (aHuman !== bHuman) return bHuman - aHuman;
    const da = dist2D(a.x, a.z, state.ball.x, state.ball.z);
    const db = dist2D(b.x, b.z, state.ball.x, state.ball.z);
    return da - db;
  });

  const recipient = pool[0];

  // Clear current holder & offside trap for clean referee restart/pass
  for (const p of state.players) {
    p.hasBall = false;
  }
  state.offsideTrack = null;

  const dir = normalize2D(recipient.x - state.ball.x, recipient.z - state.ball.z);
  const passDirX = dir.len > 0.05 ? dir.x : recipient.team === 'A' ? 0 : 0;
  const passDirZ = dir.len > 0.05 ? dir.z : recipient.team === 'A' ? -1 : 1;

  // Position Referee cleanly beside the ball facing the recipient and kick!
  const halfW = state.pitch.width / 2;
  const halfL = state.pitch.length / 2;
  state.referee.x = clamp(state.ball.x - passDirX * 0.72, -halfW + 0.6, halfW - 0.6);
  state.referee.z = clamp(state.ball.z - passDirZ * 0.72, -halfL + 0.6, halfL - 0.6);
  state.referee.vx = 0;
  state.referee.vz = 0;
  state.referee.yaw = Math.atan2(passDirX, passDirZ);
  state.referee.animState = 'pass';
  state.referee.animTimer = 0.5;
  state.referee.passCooldown = 1.6;
  state.referee.stallTimer = 0;
  state.referee.nextPreferredTeam = targetTeam === 'A' ? 'B' : 'A';
  state.referee.lastRecipientName = recipient.name;
  state.referee.lastRecipientTeam = targetTeam;

  const teamLabel = targetTeam === 'A' ? state.teamAName : state.teamBName;
  state.referee.announcement = `Referee passes to ${recipient.name} (${teamLabel})`;
  state.referee.announcementTimer = 2.6;

  const speed = clamp(8.4 + dir.len * 0.58, 8.8, 16.5);
  state.ball.y = Math.max(state.ball.radius, state.ball.y);
  state.ball.vx = passDirX * speed;
  state.ball.vz = passDirZ * speed;
  state.ball.vy = dir.len > 9 ? 2.1 : 0.7;
  state.ball.spinX = passDirZ * 2.4;
  state.ball.spinZ = -passDirX * 2.4;
  state.ball.lastTouchTeam = targetTeam;
  state.ball.lastTouchPlayerId = recipient.id;
  state.ball.lastTouchName = recipient.name;
  state.ball.passChainTeam = targetTeam;
  state.ball.passChainCount = 1;

  events.push({
    type: 'referee_pass',
    x: state.ball.x,
    y: state.ball.y,
    z: state.ball.z,
    team: targetTeam,
    playerName: recipient.name,
  });

  return { recipientName: recipient.name, team: targetTeam };
}

function findBestPassTarget(
  state: FootballMatchState,
  passer: FootballPlayerState,
  aimX: number,
  aimZ: number,
  isThrough: boolean
): FootballPlayerState | null {
  const mates = state.players.filter(
    (p) => p.team === passer.team && p.id !== passer.id
  );
  if (mates.length === 0) return null;

  const dirNorm = normalize2D(aimX, aimZ);
  let bestMate: FootballPlayerState | null = null;
  let bestScore = -Infinity;

  const attackSign = passer.team === 'A' ? 1 : -1;

  for (const m of mates) {
    const toMateX = m.x - passer.x;
    const toMateZ = m.z - passer.z;
    const d = Math.hypot(toMateX, toMateZ);
    if (d < 1.2) continue;
    const nX = toMateX / d;
    const nZ = toMateZ / d;
    const align = dirNorm.len > 0.1 ? nX * dirNorm.x + nZ * dirNorm.z : nZ * attackSign;
    const roleBonus = m.role === 'gk' ? -0.9 : 0.25;
    const forwardBonus = isThrough ? (toMateZ * attackSign > 0 ? 0.8 : -0.4) : 0;
    const score = align * 2.1 + roleBonus + forwardBonus - d * 0.025;
    if (score > bestScore) {
      bestScore = score;
      bestMate = m;
    }
  }
  return bestMate;
}

function performPlayerPass(
  state: FootballMatchState,
  player: FootballPlayerState,
  aimX: number,
  aimZ: number,
  isThrough: boolean,
  events: FootballSimEvent[]
): boolean {
  const distToBall = dist2D(player.x, player.z, state.ball.x, state.ball.z);
  if (!player.hasBall && distToBall > 1.35) return false;
  if (player.kickCooldown > 0) return false;

  const target = findBestPassTarget(state, player, aimX, aimZ, isThrough);
  const attackSign = player.team === 'A' ? 1 : -1;
  let dirX = aimX;
  let dirZ = aimZ;
  let speed = isThrough ? 14.2 : 12.2;
  let loftY = isThrough ? 2.4 : 0.9;

  if (target) {
    const leadSec = isThrough ? 0.42 : 0.16;
    const tx = target.x + target.vx * leadSec;
    const tz = target.z + target.vz * leadSec + (isThrough ? attackSign * 2.2 : 0);
    const n = normalize2D(tx - state.ball.x, tz - state.ball.z);
    dirX = n.x;
    dirZ = n.z;
    speed = clamp(9.4 + n.len * (isThrough ? 0.56 : 0.46), 9.5, 19.5);
    loftY = n.len > 12 ? 3.8 : isThrough ? 1.8 : 0.75;
  } else {
    const n = normalize2D(aimX, aimZ);
    dirX = n.len > 0.1 ? n.x : Math.sin(player.yaw);
    dirZ = n.len > 0.1 ? n.z : Math.cos(player.yaw);
  }

  player.hasBall = false;
  player.kickCooldown = 0.28;
  player.yaw = Math.atan2(dirX, dirZ);
  player.animState = isThrough ? 'through_pass' : 'pass';
  player.animTimer = 0.28;

  state.ball.vx = dirX * speed;
  state.ball.vz = dirZ * speed;
  state.ball.vy = loftY;
  state.ball.spinX = dirZ * 3.5;
  state.ball.spinZ = -dirX * 3.5;
  state.ball.lastTouchTeam = player.team;
  state.ball.lastTouchPlayerId = player.id;
  state.ball.lastTouchName = player.name;
  state.ball.lastTouchDistFromGoal = Math.abs((player.team === 'A' ? 1 : -1) * (state.pitch.length / 2) - state.ball.z);

  if (state.ball.passChainTeam === player.team) {
    state.ball.passChainCount += 1;
  } else {
    state.ball.passChainTeam = player.team;
    state.ball.passChainCount = 1;
  }

  if (player.team === 'A') state.stats.teamAPasses += 1;
  else state.stats.teamBPasses += 1;

  // Offside Rule Check: Snapshot teammates in opponent's half ahead of ball AND 2nd-last opponent
  if (state.mode !== 'training' && state.pitch.playersPerTeam >= 3) {
    const oppPlayers = state.players
      .filter((o) => o.team !== player.team)
      .sort((a, b) => (player.team === 'A' ? b.z - a.z : a.z - b.z));
    const secondLastOpp = oppPlayers[1] ?? oppPlayers[0];
    if (secondLastOpp) {
      const offsideIds = state.players
        .filter((mate) => {
          if (mate.team !== player.team || mate.id === player.id || mate.role === 'gk') return false;
          const inOppHalf = mate.z * attackSign > 0.25;
          const aheadOfBall = (mate.z - state.ball.z) * attackSign > 0.25;
          const pastSecondLastDefender = (mate.z - secondLastOpp.z) * attackSign > 0.35;
          return inOppHalf && aheadOfBall && pastSecondLastDefender;
        })
        .map((m) => m.id);
      state.offsideTrack =
        offsideIds.length > 0 ? { team: player.team, offsidePlayerIds: offsideIds } : null;
    } else {
      state.offsideTrack = null;
    }
  } else {
    state.offsideTrack = null;
  }

  // Auto-switch control to human teammate receiving only in single-player modes
  const isSingleHumanMode =
    state.mode !== 'local_2p' &&
    state.mode !== 'local_3p' &&
    state.mode !== 'online' &&
    state.mode !== 'private';
  if (target && isSingleHumanMode && target.team === (state.players.find((x) => x.id === state.activeP1Id)?.team || 'A') && target.role !== 'gk') {
    for (const p of state.players) {
      if (p.team === target.team) p.controlSlot = p.id === target.id ? 'p1' : 'ai';
    }
    state.activeP1Id = target.id;
  }

  events.push({
    type: 'pass',
    x: state.ball.x,
    y: state.ball.y,
    z: state.ball.z,
    team: player.team,
    playerName: player.name,
  });
  return true;
}

function performPlayerShot(
  state: FootballMatchState,
  player: FootballPlayerState,
  aimX: number,
  aimZ: number,
  powerRatio: number,
  events: FootballSimEvent[]
): boolean {
  const distToBall = dist2D(player.x, player.z, state.ball.x, state.ball.z);
  if (!player.hasBall && distToBall > 1.45) return false;
  if (player.kickCooldown > 0) return false;

  const targetGoalZ = player.team === 'A' ? state.pitch.length / 2 : -state.pitch.length / 2;
  const cornerBiasX =
    Math.abs(aimX) > 0.2 ? clamp(aimX, -1, 1) * (state.pitch.goalWidth * 0.36) : (player.x > 0 ? -1.1 : 1.1);
  const toGoal = normalize2D(cornerBiasX - state.ball.x, targetGoalZ - state.ball.z);

  const clampedPower = clamp(powerRatio, 0.15, 1.0);
  const shotSpeed = 16.5 + clampedPower * 10.5;
  const liftY = 1.65 + clampedPower * 2.9;

  player.hasBall = false;
  player.kickCooldown = 0.32;
  player.yaw = Math.atan2(toGoal.x, toGoal.z);
  player.animState = clampedPower > 0.62 ? 'power_shot' : 'shoot';
  player.animTimer = 0.34;

  state.ball.vx = toGoal.x * shotSpeed;
  state.ball.vz = toGoal.z * shotSpeed;
  state.ball.vy = liftY;
  // Subtle curl spin toward target corner
  state.ball.spinX = toGoal.z * 6.5;
  state.ball.spinZ = -toGoal.x * 6.5 + (aimX > 0 ? 4.2 : -4.2);

  state.ball.lastTouchTeam = player.team;
  state.ball.lastTouchPlayerId = player.id;
  state.ball.lastTouchName = player.name;
  state.ball.lastTouchDistFromGoal = Math.abs(targetGoalZ - state.ball.z);

  if (player.team === 'A') state.stats.teamAShots += 1;
  else state.stats.teamBShots += 1;

  events.push({
    type: clampedPower > 0.62 ? 'power_kick' : 'kick',
    x: state.ball.x,
    y: state.ball.y,
    z: state.ball.z,
    team: player.team,
    playerName: player.name,
    intensity: clampedPower,
  });
  return true;
}

function performPlayerTackle(
  state: FootballMatchState,
  player: FootballPlayerState,
  moveDirX: number,
  moveDirZ: number,
  events: FootballSimEvent[]
): boolean {
  if (player.tackleCooldown > 0 || player.stunTimer > 0) return false;

  const speed = Math.hypot(player.vx, player.vz);
  const isSlide = speed > 4.6;
  const dir = normalize2D(
    Math.abs(moveDirX) + Math.abs(moveDirZ) > 0.05 ? moveDirX : Math.sin(player.yaw),
    Math.abs(moveDirX) + Math.abs(moveDirZ) > 0.05 ? moveDirZ : Math.cos(player.yaw)
  );

  player.tackleCooldown = isSlide ? 0.95 : 0.55;
  player.stunTimer = isSlide ? 0.42 : 0.22;
  player.animState = isSlide ? 'slide_tackle' : 'tackle';
  player.animTimer = player.stunTimer;
  player.yaw = Math.atan2(dir.x, dir.z);

  const lungeSpeed = isSlide ? 10.6 : 7.4;
  player.slideVx = dir.x * lungeSpeed;
  player.slideVz = dir.z * lungeSpeed;

  events.push({
    type: isSlide ? 'slide' : 'tackle',
    x: player.x,
    y: 0.1,
    z: player.z,
    team: player.team,
    playerName: player.name,
  });

  // Check tackle steal against ball or carrier
  const reach = isSlide ? 1.85 : 1.45;
  const dBall = dist2D(player.x + dir.x * 0.65, player.z + dir.z * 0.65, state.ball.x, state.ball.z);
  let wonCleanly = false;
  if (dBall <= reach && state.ball.y < 1.2) {
    wonCleanly = true;
    for (const other of state.players) {
      if (other.hasBall && other.team !== player.team) {
        other.hasBall = false;
        other.stunTimer = 0.55;
        other.animState = 'miss_frustration';
        other.animTimer = 0.5;
      }
    }
    state.ball.vx = dir.x * 8.2;
    state.ball.vz = dir.z * 8.2;
    state.ball.vy = 0.6;
    state.ball.lastTouchTeam = player.team;
    state.ball.lastTouchPlayerId = player.id;
    state.ball.lastTouchName = player.name;
    state.ball.passChainTeam = player.team;
    state.ball.passChainCount = 0;
    state.offsideTrack = null;

    if (player.team === 'A') state.stats.teamATackles += 1;
    else state.stats.teamBTackles += 1;

    player.animState = 'win_tackle';
    player.animTimer = 0.35;
  }

  // Foul Detection: reckless slide or tackle colliding into opponent body without touching ball
  if (!wonCleanly && state.mode !== 'training') {
    const foulReach = isSlide ? 1.55 : 1.15;
    const hitOpp = state.players.find(
      (o) =>
        o.team !== player.team &&
        o.role !== 'gk' &&
        dist2D(player.x + dir.x * 0.55, player.z + dir.z * 0.55, o.x, o.z) <= foulReach
    );
    if (hitOpp) {
      for (const p of state.players) p.hasBall = false;
      hitOpp.stunTimer = 0.6;
      hitOpp.animState = 'miss_frustration';
      hitOpp.animTimer = 0.55;
      player.stunTimer = 0.8;
      player.tackleCooldown = 1.4;

      const halfW = state.pitch.width / 2;
      const halfL = state.pitch.length / 2;
      state.phase = 'restart_pause';
      state.phaseTimer = 1.05;
      state.restartLabel = 'FOUL · FREE KICK';
      state.restartSpotX = clamp(hitOpp.x, -halfW + 1.5, halfW - 1.5);
      state.restartSpotZ = clamp(hitOpp.z, -halfL + 2.5, halfL - 2.5);
      state.restartTeam = hitOpp.team;
      state.offsideTrack = null;
      events.push({
        type: 'foul',
        x: hitOpp.x,
        y: 0.4,
        z: hitOpp.z,
        team: player.team,
        playerName: player.name,
      });
    }
  }

  return true;
}

function updateAiPlayerControl(
  state: FootballMatchState,
  player: FootballPlayerState,
  dt: number,
  events: FootballSimEvent[]
): FootballInputState {
  const input: FootballInputState = { ...EMPTY_FOOTBALL_INPUT };
  const tuning = DIFFICULTY_TUNING[state.difficulty];
  const halfL = state.pitch.length / 2;
  const halfGoalW = state.pitch.goalWidth / 2;
  const ownGoalZ = player.team === 'A' ? -halfL : halfL;
  const oppGoalZ = -ownGoalZ;
  const attackDir = player.team === 'A' ? 1 : -1;

  // Goalkeeper AI
  if (player.role === 'gk') {
    const targetZ = ownGoalZ + attackDir * 1.45;
    const clampX = clamp(state.ball.x * 0.72, -halfGoalW + 0.55, halfGoalW - 0.55);
    const toTarget = normalize2D(clampX - player.x, targetZ - player.z);
    if (toTarget.len > 0.15) {
      input.moveX = toTarget.x;
      input.moveZ = toTarget.z;
    }
    // Check incoming dangerous shot near own goal
    const ballMovingTowardGoal = (player.team === 'A' && state.ball.vz < -4.5) || (player.team === 'B' && state.ball.vz > 4.5);
    const distToBall = dist2D(player.x, player.z, state.ball.x, state.ball.z);
    if (ballMovingTowardGoal && distToBall < 4.5 && player.tackleCooldown <= 0 && Math.abs(state.ball.z - ownGoalZ) < 6.5) {
      const diveSide = state.ball.x < player.x ? -1 : 1;
      player.animState = diveSide < 0 ? 'gk_dive_left' : 'gk_dive_right';
      player.animTimer = 0.45;
      player.tackleCooldown = 0.9;
      player.slideVx = diveSide * 6.5 * tuning.gkReflex;
      player.slideVz = 0;
      player.stunTimer = 0.32;
    }
    // If GK holds or touches ball close, distribute immediately
    if (player.hasBall) {
      performPlayerPass(state, player, 0, attackDir, false, events);
    }
    return input;
  }

  // Outfield AI
  const teamBallHolder = state.players.find((p) => p.team === player.team && p.hasBall);
  const oppBallHolder = state.players.find((p) => p.team !== player.team && p.hasBall);

  // Closest non-GK AI teammate to ball chases/presses
  const myTeamOutfield = state.players.filter((p) => p.team === player.team && p.role !== 'gk');
  let closestId = player.id;
  let closestDist = Infinity;
  for (const m of myTeamOutfield) {
    const d = dist2D(m.x, m.z, state.ball.x, state.ball.z);
    if (d < closestDist) {
      closestDist = d;
      closestId = m.id;
    }
  }

  if (player.hasBall) {
    const distGoal = dist2D(player.x, player.z, 0, oppGoalZ);
    player.aiThinkTimer -= dt;
    if (player.aiThinkTimer <= 0) {
      player.aiThinkTimer = tuning.reactionSec;
      // Shoot when inside attacking third with angle
      if (distGoal < state.pitch.length * 0.42) {
        const power = clamp(0.45 + (1 - distGoal / (state.pitch.length * 0.45)) * 0.5, 0.35, 0.95);
        performPlayerShot(state, player, player.x > 0 ? -0.7 : 0.7, attackDir, power, events);
        return input;
      }
      // Consider passing if opponent closes in tightly
      const nearestOpp = state.players
        .filter((o) => o.team !== player.team)
        .reduce((min, o) => Math.min(min, dist2D(o.x, o.z, player.x, player.z)), Infinity);
      if (nearestOpp < 3.4 && myTeamOutfield.length > 1 && Math.random() < tuning.passAccuracy) {
        performPlayerPass(state, player, 0, attackDir, nearestOpp < 2.4, events);
        return input;
      }
    }
    const drive = normalize2D((player.x > 4 ? -0.35 : player.x < -4 ? 0.35 : 0) - player.x * 0.08, oppGoalZ - player.z);
    input.moveX = drive.x;
    input.moveZ = drive.z;
    input.sprint = distGoal > 10 && player.stamina > 35;
    return input;
  }

  if (!teamBallHolder && closestId === player.id) {
    // Chase loose or opponent-held ball
    const chase = normalize2D(state.ball.x - player.x, state.ball.z - player.z);
    input.moveX = chase.x;
    input.moveZ = chase.z;
    input.sprint = closestDist > 4 && player.stamina > 25;

    if (
      oppBallHolder &&
      closestDist < tuning.tackleRange &&
      player.tackleCooldown <= 0 &&
      Math.random() < tuning.pressAggression * 0.25
    ) {
      input.tacklePressed = true;
    }
    return input;
  }

  // Support / defensive zone positioning
  const desiredZ = clamp(
    player.homeZ + (state.ball.z - 0) * (teamBallHolder ? 0.48 : 0.32),
    -halfL + 2.5,
    halfL - 2.5
  );
  const desiredX = clamp(
    player.homeX + (state.ball.x - player.homeX) * 0.28,
    -state.pitch.width / 2 + 1.5,
    state.pitch.width / 2 - 1.5
  );
  const toZone = normalize2D(desiredX - player.x, desiredZ - player.z);
  if (toZone.len > 0.45) {
    input.moveX = toZone.x * 0.88;
    input.moveZ = toZone.z * 0.88;
  }
  return input;
}

export function stepFootballEngine(
  state: FootballMatchState,
  dtRaw: number,
  p1Input: FootballInputState,
  p2Input: FootballInputState = EMPTY_FOOTBALL_INPUT,
  p3Input: FootballInputState = EMPTY_FOOTBALL_INPUT
): FootballSimEvent[] {
  const events: FootballSimEvent[] = [];
  const dt = Math.min(0.05, Math.max(0.001, dtRaw));

  if (state.phase === 'paused' || state.phase === 'fulltime') {
    return events;
  }

  if (state.referee.announcementTimer > 0) {
    state.referee.announcementTimer = Math.max(0, state.referee.announcementTimer - dt);
    if (state.referee.announcementTimer === 0) {
      state.referee.announcement = '';
    }
  }
  if (state.referee.passCooldown > 0) {
    state.referee.passCooldown = Math.max(0, state.referee.passCooldown - dt);
  }
  if (state.referee.animTimer > 0) {
    state.referee.animTimer = Math.max(0, state.referee.animTimer - dt);
  }

  // Handle celebration or brief restart phases
  if (state.phase === 'goal_celebration') {
    state.phaseTimer -= dt;
    for (const p of state.players) {
      p.animTimer += dt;
      if (p.team === state.lastGoalTeam) {
        if (p.celebrateStyle === 'sky_jump') {
          p.animState = 'celebrate_jump';
        } else if (p.celebrateStyle === 'team_huddle') {
          p.animState = 'celebrate_team';
        } else {
          p.animState = 'celebrate_run';
          p.x += Math.sin(p.yaw) * 3.4 * dt;
          p.z += Math.cos(p.yaw) * 3.4 * dt;
        }
      } else {
        p.animState = 'miss_frustration';
      }
    }
    if (state.phaseTimer <= 0) {
      const nextKickoff: 'A' | 'B' = state.lastGoalTeam === 'A' ? 'B' : 'A';
      resetPositionsForKickoff(state, nextKickoff);
      state.phase = 'playing';
      events.push({ type: 'whistle_kickoff', x: 0, y: 0, z: 0 });
    }
    return events;
  }

  if (state.phase === 'halftime') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      state.period = 2;
      state.restartLabel = '';
      resetPositionsForKickoff(state, 'B');
      state.phase = 'playing';
      events.push({ type: 'whistle_kickoff', x: 0, y: 0, z: 0 });
    }
    return events;
  }

  if (state.phase === 'restart_pause') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      state.ball.x = state.restartSpotX;
      state.ball.z = state.restartSpotZ;
      state.ball.y = state.ball.radius;
      state.ball.vx = 0;
      state.ball.vy = 0;
      state.ball.vz = 0;
      state.restartLabel = '';
      state.phase = 'playing';
      // Referee officiates the restart by passing cleanly into play to the awarded team!
      triggerRefereePass(state, state.restartTeam, events);
    }
    return events;
  }

  // Match timer tick
  state.elapsedSec += dt;
  state.remainingSec = Math.max(0, state.matchDurationSec - state.elapsedSec);

  // Half-Time break at exact 50% of match duration
  if (
    state.mode !== 'training' &&
    !state.halfTimeTriggered &&
    state.elapsedSec >= state.matchDurationSec * 0.5
  ) {
    state.halfTimeTriggered = true;
    state.phase = 'halftime';
    state.phaseTimer = 2.0;
    state.restartLabel = 'HALF TIME';
    state.offsideTrack = null;
    for (const p of state.players) {
      p.hasBall = false;
      p.stamina = Math.min(100, p.stamina + 30);
    }
    events.push({ type: 'whistle_halftime', x: 0, y: 0, z: 0 });
    return events;
  }

  if (state.remainingSec <= 0 && state.mode !== 'training') {
    state.phase = 'fulltime';
    events.push({ type: 'whistle_fulltime', x: 0, y: 0, z: 0 });
    return events;
  }

  const tuning = DIFFICULTY_TUNING[state.difficulty];
  const halfL = state.pitch.length / 2;
  const halfW = state.pitch.width / 2;
  const halfGoalW = state.pitch.goalWidth / 2;

  // Handle manual switch button before moving players
  if (p1Input.switchPressed) switchActivePlayerForSlot(state, 'p1');
  if (p2Input.switchPressed && state.activeP2Id) switchActivePlayerForSlot(state, 'p2');
  if (p3Input.switchPressed && state.activeP3Id) switchActivePlayerForSlot(state, 'p3');

  // Referee dynamic pitch positioning & drop-ball pass if play stalls
  const ref = state.referee;
  const refTargetX = clamp(
    state.ball.x + (state.ball.x > 0 ? -4.2 : 4.2),
    -halfW + 1.2,
    halfW - 1.2
  );
  const refTargetZ = clamp(state.ball.z * 0.8, -halfL + 3.2, halfL - 3.2);
  const refMove = normalize2D(refTargetX - ref.x, refTargetZ - ref.z);
  const refSpeed = refMove.len > 1.0 ? 5.6 : 0;
  ref.vx += (refMove.x * refSpeed - ref.vx) * Math.min(1, 9 * dt);
  ref.vz += (refMove.z * refSpeed - ref.vz) * Math.min(1, 9 * dt);
  ref.x = clamp(ref.x + ref.vx * dt, -halfW + 0.8, halfW - 0.8);
  ref.z = clamp(ref.z + ref.vz * dt, -halfL + 1.5, halfL - 1.5);
  const lookBall = normalize2D(state.ball.x - ref.x, state.ball.z - ref.z);
  if (ref.animTimer <= 0) {
    if (lookBall.len > 0.15) {
      ref.yaw = Math.atan2(lookBall.x, lookBall.z);
    }
    const curRefSpd = Math.hypot(ref.vx, ref.vz);
    ref.animState = curRefSpd > 3.2 ? 'run' : curRefSpd > 0.5 ? 'walk' : 'idle';
  }

  // Update each player
  for (const p of state.players) {
    if (p.kickCooldown > 0) p.kickCooldown = Math.max(0, p.kickCooldown - dt);
    if (p.tackleCooldown > 0) p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
    if (p.stunTimer > 0) p.stunTimer = Math.max(0, p.stunTimer - dt);
    if (p.animTimer > 0) p.animTimer = Math.max(0, p.animTimer - dt);

    const activeInput =
      p.controlSlot === 'p1'
        ? p1Input
        : p.controlSlot === 'p2'
        ? p2Input
        : p.controlSlot === 'p3'
        ? p3Input
        : updateAiPlayerControl(state, p, dt, events);

    // Handle jump
    if (activeInput.jumpPressed && p.y <= 0.01 && p.stunTimer <= 0) {
      p.vy = 6.2;
      p.animState = 'jump';
      p.animTimer = 0.45;
      events.push({ type: 'jump', x: p.x, y: p.y, z: p.z, team: p.team });
    }

    // Handle tackle
    if (activeInput.tacklePressed && p.stunTimer <= 0 && !p.hasBall) {
      performPlayerTackle(state, p, activeInput.moveX, activeInput.moveZ, events);
    }

    // Handle pass / through / shoot for human-controlled players
    if (p.controlSlot !== 'ai' && p.stunTimer <= 0) {
      const aimX = Math.abs(activeInput.moveX) > 0.08 ? activeInput.moveX : Math.sin(p.yaw);
      const aimZ = Math.abs(activeInput.moveZ) > 0.08 ? activeInput.moveZ : Math.cos(p.yaw);

      if (activeInput.passPressed) {
        if (!performPlayerPass(state, p, aimX, aimZ, false, events)) {
          // If on defense without ball, pass button can switch active player smoothly
          if (!p.hasBall && dist2D(p.x, p.z, state.ball.x, state.ball.z) > 1.8) {
            switchActivePlayerForSlot(state, p.controlSlot);
          }
        }
      } else if (activeInput.throughPressed) {
        performPlayerPass(state, p, aimX, aimZ, true, events);
      } else if (activeInput.shootReleased) {
        performPlayerShot(state, p, aimX, aimZ, activeInput.shootChargeRatio, events);
      }
    }

    // Movement & stamina
    if (p.stunTimer > 0) {
      p.vx = p.slideVx * 0.92;
      p.vz = p.slideVz * 0.92;
      p.slideVx *= Math.pow(0.08, dt);
      p.slideVz *= Math.pow(0.08, dt);
    } else {
      const move = normalize2D(activeInput.moveX, activeInput.moveZ);
      const canSprint = activeInput.sprint && p.stamina > 4 && move.len > 0.1;
      if (canSprint) {
        p.stamina = Math.max(0, p.stamina - 22 * dt);
      } else {
        p.stamina = Math.min(100, p.stamina + 14 * dt);
      }

      const baseSpeed = p.role === 'gk' ? 5.6 : 6.7;
      const sprintBonus = canSprint ? 1.38 : 1.0;
      const dribbleFactor = p.hasBall ? 0.92 : 1.0;
      const aiFactor = p.controlSlot === 'ai' ? tuning.botSpeedScale : 1.0;
      const targetSpeed = baseSpeed * sprintBonus * dribbleFactor * aiFactor * Math.min(1, move.len);

      const targetVx = move.x * targetSpeed;
      const targetVz = move.z * targetSpeed;
      const accel = 16.0;
      p.vx += (targetVx - p.vx) * Math.min(1, accel * dt);
      p.vz += (targetVz - p.vz) * Math.min(1, accel * dt);

      const currentSpeed = Math.hypot(p.vx, p.vz);
      if (currentSpeed > 0.35) {
        const targetYaw = Math.atan2(p.vx, p.vz);
        let diff = targetYaw - p.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        p.yaw += diff * Math.min(1, 12 * dt);
      }

      if (p.animTimer <= 0) {
        if (p.y > 0.08) {
          p.animState = 'jump';
        } else if (currentSpeed < 0.45) {
          p.animState = 'idle';
        } else if (p.hasBall) {
          p.animState = 'dribble';
        } else if (canSprint && currentSpeed > 7.4) {
          p.animState = 'sprint';
        } else if (currentSpeed > 3.6) {
          p.animState = 'run';
        } else {
          p.animState = 'walk';
        }
      }
    }

    // Vertical jump gravity
    if (p.y > 0 || p.vy > 0) {
      p.vy -= 18.0 * dt;
      p.y += p.vy * dt;
      if (p.y <= 0) {
        p.y = 0;
        p.vy = 0;
      }
    }

    p.x = clamp(p.x + p.vx * dt, -halfW - 1.2, halfW + 1.2);
    p.z = clamp(p.z + p.vz * dt, -halfL - 1.6, halfL + 1.6);
  }

  // Player-to-player soft separation
  for (let i = 0; i < state.players.length; i++) {
    for (let j = i + 1; j < state.players.length; j++) {
      const a = state.players[i];
      const b = state.players[j];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const d = Math.hypot(dx, dz);
      const minSep = 0.86;
      if (d > 0.001 && d < minSep) {
        const push = (minSep - d) * 0.5;
        const nx = dx / d;
        const nz = dz / d;
        a.x -= nx * push;
        a.z -= nz * push;
        b.x += nx * push;
        b.z += nz * push;
      }
    }
  }

  // Ball physics integration
  const ball = state.ball;
  ball.vy -= 18.5 * dt;

  // Subtle spin curve in air
  ball.vx += ball.spinZ * 0.14 * dt;
  ball.vz -= ball.spinX * 0.14 * dt;

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;

  // Ground collision & turf friction
  if (ball.y <= ball.radius) {
    if (ball.vy < -1.8) {
      ball.vy = -ball.vy * 0.58;
    } else {
      ball.vy = 0;
    }
    ball.y = ball.radius;
    const turfFriction = Math.pow(0.28, dt);
    ball.vx *= turfFriction;
    ball.vz *= turfFriction;
    ball.spinX *= Math.pow(0.35, dt);
    ball.spinZ *= Math.pow(0.35, dt);
  } else {
    const airDrag = Math.pow(0.74, dt);
    ball.vx *= airDrag;
    ball.vz *= airDrag;
  }

  // Player-Ball dribble magnet & header/GK deflection
  let currentCarrier = state.players.find((p) => p.hasBall) || null;
  if (currentCarrier) {
    const dCarry = dist2D(currentCarrier.x, currentCarrier.z, ball.x, ball.z);
    if (currentCarrier.kickCooldown > 0 || currentCarrier.stunTimer > 0 || dCarry > 1.35 || ball.y > 1.35) {
      currentCarrier.hasBall = false;
      currentCarrier = null;
    }
  }

  for (const p of state.players) {
    if (p.kickCooldown > 0 || p.stunTimer > 0) continue;
    const dx = ball.x - p.x;
    const dz = ball.z - p.z;
    const d = Math.hypot(dx, dz);

    // Goalkeeper save/catch
    if (p.role === 'gk' && d < 1.15 && ball.y < 2.2) {
      const ballSpeed = Math.hypot(ball.vx, ball.vz);
      if (ballSpeed > 5.0 && ball.lastTouchTeam !== p.team) {
        events.push({ type: 'gk_save', x: ball.x, y: ball.y, z: ball.z, team: p.team });
      }
      p.animState = 'gk_catch';
      p.animTimer = 0.3;
      p.hasBall = true;
      ball.lastTouchTeam = p.team;
      ball.lastTouchPlayerId = p.id;
      ball.lastTouchName = p.name;
      ball.passChainTeam = p.team;
      ball.passChainCount = 0;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      currentCarrier = p;
      break;
    }

    // Header if player jumped to meet airborne ball
    if (p.y > 0.25 && ball.y > 0.85 && ball.y < 2.35 && d < 0.95) {
      const attackDir = p.team === 'A' ? 1 : -1;
      ball.vx = Math.sin(p.yaw) * 11.5;
      ball.vz = (Math.abs(Math.cos(p.yaw)) > 0.2 ? Math.cos(p.yaw) : attackDir) * 12.0;
      ball.vy = 2.6;
      p.kickCooldown = 0.3;
      ball.lastTouchTeam = p.team;
      ball.lastTouchPlayerId = p.id;
      ball.lastTouchName = p.name;
      events.push({ type: 'kick', x: ball.x, y: ball.y, z: ball.z, team: p.team });
      continue;
    }

    // Ground dribble capture (check Offside first if receiving teammate's pass!)
    if (!currentCarrier && d < 0.78 && ball.y <= 0.85) {
      if (
        state.offsideTrack &&
        state.offsideTrack.team === p.team &&
        state.offsideTrack.offsidePlayerIds.includes(p.id)
      ) {
        for (const pl of state.players) pl.hasBall = false;
        state.phase = 'restart_pause';
        state.phaseTimer = 1.05;
        state.restartLabel = 'OFFSIDE · FREE KICK';
        state.restartSpotX = clamp(p.x, -halfW + 1.5, halfW - 1.5);
        state.restartSpotZ = clamp(p.z, -halfL + 2.5, halfL - 2.5);
        state.restartTeam = p.team === 'A' ? 'B' : 'A';
        state.offsideTrack = null;
        events.push({
          type: 'offside',
          x: p.x,
          y: 0.4,
          z: p.z,
          team: p.team,
          playerName: p.name,
        });
        return events;
      }

      if (state.offsideTrack && state.offsideTrack.team !== p.team) {
        state.offsideTrack = null;
      }

      p.hasBall = true;
      currentCarrier = p;
      ball.lastTouchTeam = p.team;
      ball.lastTouchPlayerId = p.id;
      ball.lastTouchName = p.name;
      if (ball.passChainTeam !== p.team) {
        ball.passChainTeam = p.team;
        ball.passChainCount = 0;
      }
      if (
        p.role !== 'gk' &&
        state.mode !== 'local_2p' &&
        state.mode !== 'local_3p' &&
        state.mode !== 'online' &&
        state.mode !== 'private' &&
        p.team === (state.players.find((x) => x.id === state.activeP1Id)?.team || 'A')
      ) {
        for (const mate of state.players) {
          if (mate.team === p.team) mate.controlSlot = mate.id === p.id ? 'p1' : 'ai';
        }
        state.activeP1Id = p.id;
      }
    }
  }

  // Automatic Referee Drop-Ball Pass when live play stalls for > 3.2s with zero carrier
  if (
    !currentCarrier &&
    state.elapsedSec > 3.0 &&
    state.referee.passCooldown <= 0 &&
    Math.hypot(ball.vx, ball.vz) < 0.22
  ) {
    state.referee.stallTimer += dt;
    if (state.referee.stallTimer >= 3.2) {
      triggerRefereePass(state, 'alternate', events);
    }
  } else {
    state.referee.stallTimer = 0;
  }

  // Keep dribbled ball smoothly tucked in front of carrier's boots
  if (currentCarrier && currentCarrier.hasBall) {
    const dribbleDist = 0.56;
    const targetX = currentCarrier.x + Math.sin(currentCarrier.yaw) * dribbleDist;
    const targetZ = currentCarrier.z + Math.cos(currentCarrier.yaw) * dribbleDist;
    ball.x += (targetX - ball.x) * Math.min(1, 20 * dt);
    ball.z += (targetZ - ball.z) * Math.min(1, 20 * dt);
    ball.y = ball.radius;
    ball.vx = currentCarrier.vx;
    ball.vz = currentCarrier.vz;
    ball.vy = 0;
  }

  // Goalpost & crossbar collisions (posts at x = +-halfGoalW, z = +-halfL)
  const postRadius = 0.11;
  for (const goalSign of [-1, 1] as const) {
    const gz = goalSign * halfL;
    for (const postX of [-halfGoalW, halfGoalW]) {
      if (ball.y < state.pitch.goalHeight + ball.radius) {
        const dx = ball.x - postX;
        const dz = ball.z - gz;
        const d = Math.hypot(dx, dz);
        const minD = ball.radius + postRadius;
        if (d > 0.0001 && d < minD) {
          const nx = dx / d;
          const nz = dz / d;
          ball.x = postX + nx * minD;
          ball.z = gz + nz * minD;
          const vn = ball.vx * nx + ball.vz * nz;
          if (vn < 0) {
            ball.vx -= 1.72 * vn * nx;
            ball.vz -= 1.72 * vn * nz;
            events.push({ type: 'post_hit', x: postX, y: ball.y, z: gz });
          }
        }
      }
    }
    // Crossbar collision
    if (Math.abs(ball.x) <= halfGoalW + ball.radius) {
      const dy = ball.y - state.pitch.goalHeight;
      const dz = ball.z - gz;
      const d = Math.hypot(dy, dz);
      const minD = ball.radius + postRadius;
      if (d > 0.0001 && d < minD) {
        const ny = dy / d;
        const nz = dz / d;
        ball.y = state.pitch.goalHeight + ny * minD;
        ball.z = gz + nz * minD;
        const vn = ball.vy * ny + ball.vz * nz;
        if (vn < 0) {
          ball.vy -= 1.72 * vn * ny;
          ball.vz -= 1.72 * vn * nz;
          events.push({ type: 'post_hit', x: ball.x, y: state.pitch.goalHeight, z: gz });
        }
      }
    }
  }

  // Goal line detection!
  const inGoalMouthX = Math.abs(ball.x) < halfGoalW - postRadius * 0.5;
  const inGoalMouthY = ball.y < state.pitch.goalHeight - postRadius * 0.25;
  const scoredTeamA = ball.z > halfL + ball.radius * 0.35 && inGoalMouthX && inGoalMouthY;
  const scoredTeamB = ball.z < -halfL - ball.radius * 0.35 && inGoalMouthX && inGoalMouthY;

  if (scoredTeamA || scoredTeamB) {
    const scoringTeam: 'A' | 'B' = scoredTeamA ? 'A' : 'B';
    if (scoringTeam === 'A') state.scoreA += 1;
    else state.scoreB += 1;

    state.lastGoalTeam = scoringTeam;
    const scorerName =
      ball.lastTouchTeam === scoringTeam && ball.lastTouchName
        ? ball.lastTouchName
        : scoringTeam === 'A'
        ? state.teamAName
        : state.teamBName;
    state.lastScorerName = scorerName;

    // Slow the ball into the net interior
    ball.vx *= 0.25;
    ball.vz *= 0.25;
    ball.vy = Math.min(ball.vy, 0);

    // Update rich stats
    if (scoringTeam === 'A') {
      state.stats.teamAGoals += 1;
      const distM = Math.round(ball.lastTouchDistFromGoal * 10) / 10;
      const isPower = Math.hypot(ball.vx, ball.vz) > 4.6 || state.players.some((p) => p.id === ball.lastTouchPlayerId && p.animState === 'power_shot');
      if (distM >= 12) state.stats.teamALongGoalCount += 1;
      if (isPower) state.stats.teamAPowerGoalCount += 1;
      if (ball.passChainTeam === 'A' && ball.passChainCount >= 3) {
        state.stats.teamAPassChainGoalCount += 1;
      }
      if (state.stats.firstGoalTimeSec === null) {
        state.stats.firstGoalTimeSec = Math.round(state.elapsedSec);
      }
      state.stats.goalScorers.push({
        team: 'A',
        name: scorerName,
        minuteSec: Math.round(state.elapsedSec),
        isPower,
        distM,
      });
    } else {
      state.stats.teamBGoals += 1;
      state.stats.teamACleanSheet = false;
      if (state.scoreB > state.scoreA) state.stats.trailedBeforeWinning = true;
      state.stats.goalScorers.push({
        team: 'B',
        name: scorerName,
        minuteSec: Math.round(state.elapsedSec),
        isPower: false,
        distM: Math.round(ball.lastTouchDistFromGoal * 10) / 10,
      });
    }

    if (state.mode === 'training') {
      state.trainingTargetsHit += 1;
      state.trainingTargetX = (state.trainingTargetsHit % 2 === 0 ? 1 : -1) * (halfGoalW * 0.48);
    }

    state.phase = 'goal_celebration';
    state.phaseTimer = state.mode === 'training' ? 1.45 : 2.35;
    events.push({ type: 'net_swish', x: ball.x, y: ball.y, z: ball.z, team: scoringTeam });
    events.push({
      type: 'goal',
      x: ball.x,
      y: ball.y,
      z: ball.z,
      team: scoringTeam,
      playerName: scorerName,
    });
    return events;
  }

  // Out-of-bounds handling (sidelines & endlines outside goal mouth)
  if (Math.abs(ball.x) > halfW + ball.radius * 0.85) {
    const sideX = ball.x > 0 ? halfW - 0.65 : -halfW + 0.65;
    const clampZ = clamp(ball.z, -halfL + 1.5, halfL - 1.5);
    const awardedTeam: 'A' | 'B' = ball.lastTouchTeam === 'A' ? 'B' : 'A';
    state.phase = 'restart_pause';
    state.phaseTimer = 0.55;
    state.restartLabel = 'THROW-IN';
    state.restartSpotX = sideX;
    state.restartSpotZ = clampZ;
    state.restartTeam = awardedTeam;
    if (currentCarrier) currentCarrier.hasBall = false;
    events.push({ type: 'out_of_bounds', x: ball.x, y: ball.y, z: ball.z, team: awardedTeam });
    return events;
  }

  if (Math.abs(ball.z) > halfL + ball.radius * 0.85) {
    const overPosZ = ball.z > 0;
    const defendingTeam: 'A' | 'B' = overPosZ ? 'B' : 'A';
    const isCorner = ball.lastTouchTeam === defendingTeam;
    state.phase = 'restart_pause';
    state.phaseTimer = 0.65;
    if (isCorner) {
      state.restartLabel = 'CORNER KICK';
      state.restartSpotX = ball.x >= 0 ? halfW - 0.9 : -halfW + 0.9;
      state.restartSpotZ = overPosZ ? halfL - 0.9 : -halfL + 0.9;
      state.restartTeam = defendingTeam === 'A' ? 'B' : 'A';
    } else {
      state.restartLabel = 'GOAL KICK';
      state.restartSpotX = ball.x >= 0 ? 2.1 : -2.1;
      state.restartSpotZ = overPosZ ? halfL - 3.6 : -halfL + 3.6;
      state.restartTeam = defendingTeam;
    }
    if (currentCarrier) currentCarrier.hasBall = false;
    events.push({ type: 'out_of_bounds', x: ball.x, y: ball.y, z: ball.z, team: state.restartTeam });
  }

  return events;
}
