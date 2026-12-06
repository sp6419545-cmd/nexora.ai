export type GamingRewardGame =
  | 'racing'
  | 'carrom'
  | 'runner'
  | 'football'
  | 'tictactoe'
  | 'snakeladder'
  | 'puzzle'
  | 'memory'
  | 'math_challenge';

export interface RacingRewardInput {
  game: 'racing';
  mode: 'solo' | 'bot' | 'challenge' | 'time_trial' | 'online';
  rank: number;
  totalRacers: number;
  distanceMeters: number;
  lapsCompleted: number;
  coinsCollected: number;
  completedChallenge?: boolean;
  durationSec: number;
}

export interface CarromRewardInput {
  game: 'carrom';
  mode: 'practice' | 'bot' | 'local_2p' | 'local_3p' | 'online_2p' | 'online_3p';
  won: boolean;
  playerScore: number;
  queenCovered: boolean;
  durationSec: number;
}

export interface RunnerRewardInput {
  game: 'runner';
  mode: 'classic' | 'daily_challenge' | 'bot_race';
  score: number;
  distanceMeters: number;
  coinsCollected: number;
  maxCombo: number;
  completedChallenge?: boolean;
  beatBot?: boolean;
  durationSec: number;
}

export interface FootballRewardInput {
  game: 'football';
  mode:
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
  format: '1v1' | '2v2' | '3v3' | '5v5' | '11v11';
  difficulty?: 'easy' | 'medium' | 'hard' | 'expert';
  goalsScored: number;
  goalsConceded: number;
  passesCompleted: number;
  tacklesWon: number;
  won: boolean;
  draw?: boolean;
  tournamentWon?: boolean;
  completedChallenge?: boolean;
  missionBonusXp?: number;
  missionBonusCoins?: number;
  durationSec: number;
}

export interface ArcadeBoardRewardInput {
  game: 'tictactoe' | 'snakeladder' | 'puzzle' | 'memory' | 'math_challenge';
  mode?: string;
  difficulty?: string;
  won: boolean;
  draw?: boolean;
  score: number;
  durationSec: number;
}

export type GameRewardClaimPayload =
  | RacingRewardInput
  | CarromRewardInput
  | RunnerRewardInput
  | FootballRewardInput
  | ArcadeBoardRewardInput;

export interface ComputedGameReward {
  game: GamingRewardGame;
  xpEarned: number;
  coinsEarned: number;
  description: string;
  eventIdPrefix: string;
}

export const MAX_DAILY_GAME_XP = 900;
export const MAX_DAILY_GAME_COINS = 1200;

export interface DailyGamingMission {
  id: string;
  game: GamingRewardGame | 'any';
  title: string;
  description: string;
  target: number;
  rewardXp: number;
  rewardCoins: number;
}

export interface GamingAchievementDef {
  id: string;
  game: GamingRewardGame;
  title: string;
  description: string;
  icon: string;
}

export const GAMING_ACHIEVEMENTS: GamingAchievementDef[] = [
  {
    id: 'racing_first_win',
    game: 'racing',
    title: 'Grand Prix Victor',
    description: 'Finish 1st place in a 2D Car Racing match.',
    icon: 'trophy',
  },
  {
    id: 'racing_challenge_ace',
    game: 'racing',
    title: 'Circuit Challenger',
    description: 'Complete a Racing Challenge Mode level.',
    icon: 'flag',
  },
  {
    id: 'carrom_queen_master',
    game: 'carrom',
    title: 'Red Queen Tactician',
    description: 'Pocket & cover the Red Queen in Carrom Striker.',
    icon: 'crown',
  },
  {
    id: 'carrom_online_winner',
    game: 'carrom',
    title: 'Striker Champion',
    description: 'Win a 2P or 3P Carrom match.',
    icon: 'target',
  },
  {
    id: 'runner_500m',
    game: 'runner',
    title: 'Neon Sprinter',
    description: 'Run 500m or more in Endless Runner.',
    icon: 'zap',
  },
  {
    id: 'runner_bot_beater',
    game: 'runner',
    title: 'Pace Breaker',
    description: 'Beat the Computer Ghost Runner in Bot Race mode.',
    icon: 'award',
  },
  {
    id: 'football_first_goal',
    game: 'football',
    title: '3D Stadium Striker',
    description: 'Score your first goal in NEXORA 3D Mini Football.',
    icon: 'trophy',
  },
  {
    id: 'football_hattrick',
    game: 'football',
    title: 'Hat-Trick Hero',
    description: 'Score 3 or more goals in a single 3D Mini Football match.',
    icon: 'flame',
  },
  {
    id: 'football_tournament_champ',
    game: 'football',
    title: 'NEXORA Cup Champion',
    description: 'Win a Knockout Tournament in 3D Mini Football.',
    icon: 'crown',
  },
  {
    id: 'football_expert_slayer',
    game: 'football',
    title: 'Expert Tactician',
    description: 'Defeat Expert difficulty Bots in 3D Mini Football.',
    icon: 'shield',
  },
  {
    id: 'ttt_strategist',
    game: 'tictactoe',
    title: 'Grid Strategist',
    description: 'Win or draw against Minimax AI in Tic-Tac-Toe.',
    icon: 'target',
  },
  {
    id: 'snakeladder_climber',
    game: 'snakeladder',
    title: 'Square 100 Victor',
    description: 'Reach square 100 first in Snake & Ladder.',
    icon: 'trophy',
  },
  {
    id: 'puzzle_solver',
    game: 'puzzle',
    title: 'Tile Tactician',
    description: 'Solve a Sliding Tile Puzzle cleanly.',
    icon: 'award',
  },
  {
    id: 'memory_master',
    game: 'memory',
    title: 'Photographic Recall',
    description: 'Match all STEM formula pairs in Memory Challenge.',
    icon: 'zap',
  },
  {
    id: 'math_sprinter',
    game: 'math_challenge',
    title: 'Mental Math Ace',
    description: 'Score 50+ points in timed Math Challenge.',
    icon: 'crown',
  },
];

export function getDailyGamingMissions(dateKey: string): DailyGamingMission[] {
  return [
    {
      id: `mission_race_${dateKey}`,
      game: 'racing',
      title: 'Apex Driver',
      description: 'Complete 1 Car Racing race or challenge level.',
      target: 1,
      rewardXp: 35,
      rewardCoins: 45,
    },
    {
      id: `mission_carrom_${dateKey}`,
      game: 'carrom',
      title: 'Carrom Striker Pro',
      description: 'Play a 2-Player or 3-Player Carrom match.',
      target: 1,
      rewardXp: 35,
      rewardCoins: 45,
    },
    {
      id: `mission_runner_${dateKey}`,
      game: 'runner',
      title: 'Endless Coin Dash',
      description: 'Collect 25+ coins in Endless Runner runs today.',
      target: 25,
      rewardXp: 40,
      rewardCoins: 60,
    },
  ];
}

export function computeServerSideGameReward(
  payload: GameRewardClaimPayload
): ComputedGameReward {
  const safeDuration = Math.max(0, Math.min(3600, Number(payload.durationSec) || 0));

  if (payload.game === 'racing') {
    const rank = Math.max(1, Math.min(4, Math.round(Number(payload.rank) || 1)));
    const totalRacers = Math.max(1, Math.min(4, Math.round(Number(payload.totalRacers) || 1)));
    const dist = Math.max(0, Math.min(25000, Number(payload.distanceMeters) || 0));
    const laps = Math.max(0, Math.min(10, Math.round(Number(payload.lapsCompleted) || 0)));
    const pickups = Math.max(0, Math.min(120, Math.round(Number(payload.coinsCollected) || 0)));

    if (dist < 150 || safeDuration < 6) {
      return {
        game: 'racing',
        xpEarned: 8,
        coinsEarned: 5,
        description: '2D Car Racing warm-up run',
        eventIdPrefix: 'race',
      };
    }

    const podiumBonusXp =
      totalRacers > 1 ? (rank === 1 ? 34 : rank === 2 ? 22 : rank === 3 ? 14 : 8) : 14;
    const modeBonusXp =
      payload.mode === 'online'
        ? 14
        : payload.mode === 'challenge' && payload.completedChallenge
        ? 22
        : payload.mode === 'bot' && rank === 1
        ? 16
        : 6;
    const distanceBonusXp = Math.min(18, Math.floor(dist / 250) + laps * 2);
    const xpEarned = Math.max(10, Math.min(95, podiumBonusXp + modeBonusXp + distanceBonusXp));

    const rankCoins = totalRacers > 1 ? (rank === 1 ? 45 : rank === 2 ? 28 : 16) : 15;
    const coinsEarned = Math.max(
      8,
      Math.min(120, rankCoins + Math.min(50, pickups * 2) + (payload.completedChallenge ? 20 : 0))
    );

    return {
      game: 'racing',
      xpEarned,
      coinsEarned,
      description: `2D Car Racing (${payload.mode}) • Finish #${rank}/${totalRacers}`,
      eventIdPrefix: 'race',
    };
  }

  if (payload.game === 'carrom') {
    const score = Math.max(0, Math.min(500, Math.round(Number(payload.playerScore) || 0)));
    if (safeDuration < 10 && score === 0) {
      return {
        game: 'carrom',
        xpEarned: 10,
        coinsEarned: 6,
        description: 'Carrom Striker quick match',
        eventIdPrefix: 'carrom',
      };
    }

    const winXp = payload.won ? 38 : 16;
    const modeXp = payload.mode.startsWith('online') ? 16 : payload.mode === 'bot' ? 12 : 8;
    const queenXp = payload.queenCovered ? 15 : 0;
    const scoreXp = Math.min(25, Math.floor(score / 8));
    const xpEarned = Math.max(12, Math.min(110, winXp + modeXp + queenXp + scoreXp));

    const winCoins = payload.won ? 50 : 18;
    const coinsEarned = Math.max(
      10,
      Math.min(130, winCoins + (payload.queenCovered ? 25 : 0) + Math.min(40, Math.floor(score / 4)))
    );

    return {
      game: 'carrom',
      xpEarned,
      coinsEarned,
      description: `Carrom Striker (${payload.mode})${payload.won ? ' • Victory' : ''}`,
      eventIdPrefix: 'carrom',
    };
  }

  if (payload.game === 'football') {
    const goals = Math.max(0, Math.min(25, Math.round(Number(payload.goalsScored) || 0)));
    const passes = Math.max(0, Math.min(150, Math.round(Number(payload.passesCompleted) || 0)));
    const tackles = Math.max(0, Math.min(80, Math.round(Number(payload.tacklesWon) || 0)));
    const bonusXp = Math.max(0, Math.min(50, Math.round(Number(payload.missionBonusXp) || 0)));
    const bonusCoins = Math.max(0, Math.min(80, Math.round(Number(payload.missionBonusCoins) || 0)));

    if (safeDuration < 12 && goals === 0 && payload.mode !== 'training') {
      return {
        game: 'football',
        xpEarned: 8,
        coinsEarned: 5,
        description: '3D Mini Football warm-up kickabout',
        eventIdPrefix: 'football',
      };
    }

    const resultXp = payload.won ? 42 : payload.draw ? 26 : 16;
    const modeXp =
      payload.tournamentWon
        ? 38
        : payload.completedChallenge
        ? 30
        : payload.mode === 'online' || payload.mode === 'private'
        ? 18
        : payload.difficulty === 'expert' && payload.won
        ? 24
        : 8;
    const perfXp = Math.min(28, goals * 6 + Math.floor(passes / 4) + tackles * 2);
    const xpEarned = Math.max(10, Math.min(140, resultXp + modeXp + perfXp + bonusXp));

    const resultCoins = payload.won ? 58 : payload.draw ? 32 : 18;
    const perfCoins = Math.min(48, goals * 9 + tackles * 3 + Math.floor(passes / 3));
    const coinsEarned = Math.max(
      8,
      Math.min(
        200,
        resultCoins +
          perfCoins +
          (payload.tournamentWon ? 55 : payload.completedChallenge ? 35 : 0) +
          bonusCoins
      )
    );

    return {
      game: 'football',
      xpEarned,
      coinsEarned,
      description: `3D Mini Football (${payload.format} • ${payload.mode})${payload.won ? ' • Victory' : ''}`,
      eventIdPrefix: 'football',
    };
  }

  if (payload.game === 'runner') {
    // Endless Runner
    const dist = Math.max(0, Math.min(50000, Math.round(Number(payload.distanceMeters) || 0)));
    const pickups = Math.max(0, Math.min(300, Math.round(Number(payload.coinsCollected) || 0)));
    const combo = Math.max(0, Math.min(100, Math.round(Number(payload.maxCombo) || 0)));

    if (dist < 40 || safeDuration < 4) {
      return {
        game: 'runner',
        xpEarned: 6,
        coinsEarned: 4,
        description: 'Endless Runner sprint',
        eventIdPrefix: 'runner',
      };
    }

    const distXp = Math.min(42, Math.floor(dist / 35));
    const bonusXp =
      (payload.completedChallenge ? 24 : 0) +
      (payload.beatBot ? 20 : 0) +
      Math.min(12, Math.floor(combo / 3));
    const xpEarned = Math.max(8, Math.min(90, 10 + distXp + bonusXp));

    const coinsEarned = Math.max(
      6,
      Math.min(
        140,
        Math.min(80, pickups) +
          Math.min(25, Math.floor(dist / 60)) +
          (payload.completedChallenge ? 20 : 0) +
          (payload.beatBot ? 20 : 0)
      )
    );

    return {
      game: 'runner',
      xpEarned,
      coinsEarned,
      description: `Endless Runner (${dist}m • ${pickups} coins)`,
      eventIdPrefix: 'runner',
    };
  }

  // Arcade Board & Brain Games (tictactoe, snakeladder, puzzle, memory, math_challenge)
  const score = Math.max(0, Math.min(2000, Math.round(Number(payload.score) || 0)));
  const diffBonus = payload.difficulty === 'hard' || payload.difficulty === 'jee_sprint' ? 12 : 4;
  const resultXp = payload.won ? 28 : payload.draw ? 16 : 8;
  const scoreXp = Math.min(20, Math.floor(score / 15));
  const xpEarned = Math.max(8, Math.min(75, resultXp + diffBonus + scoreXp));
  const coinsEarned = Math.max(
    8,
    Math.min(95, (payload.won ? 36 : payload.draw ? 20 : 10) + diffBonus + Math.min(25, Math.floor(score / 10)))
  );
  const labelMap: Record<string, string> = {
    tictactoe: 'Tic-Tac-Toe',
    snakeladder: 'Snake & Ladder',
    puzzle: 'Sliding Tile Puzzle',
    memory: 'Memory Challenge',
    math_challenge: 'Math Challenge',
  };
  return {
    game: payload.game,
    xpEarned,
    coinsEarned,
    description: `${labelMap[payload.game]}${payload.won ? ' • Victory' : payload.draw ? ' • Draw' : ''}`,
    eventIdPrefix: payload.game,
  };
}
