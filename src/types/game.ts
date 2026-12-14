export type GameMode = "custom_auction" | "movie_crew" | "keep_or_cut";

export type RoomPhase = "lobby" | "playing" | "results";

export type MovieSubCategory =
  | "hero"
  | "heroine"
  | "director"
  | "music"
  | "comedian"
  | "villain";

export const MOVIE_SUB_CATEGORIES: readonly {
  key: MovieSubCategory;
  label: string;
  shortLabel: string;
}[] = [
  { key: "hero", label: "Male Actor (Hero)", shortLabel: "Hero" },
  { key: "heroine", label: "Female Actor (Heroine)", shortLabel: "Heroine" },
  { key: "director", label: "Director", shortLabel: "Director" },
  { key: "music", label: "Music Director", shortLabel: "Music" },
  { key: "comedian", label: "Comedian", shortLabel: "Comedian" },
  { key: "villain", label: "Villain", shortLabel: "Villain" },
];

export interface PoolItem {
  id: string;
  title: string;
  subtitle: string;
  contextTag: string;
  subCategory?: MovieSubCategory;
  pointValue?: number; // Hidden 10..100 value revealed only in ResultsView
  status: "pending" | "sold" | "unsold";
  soldToPlayerId?: string;
  soldPrice?: number;
}

export interface KeepCutDecision {
  choice: "keep" | "cut";
  autoAssigned: boolean;
}

export interface PlayerState {
  id: string;
  name: string;
  avatar: string;
  isHost: boolean;
  joinedAt: number;
  budget: number;
  purchasedItems: PoolItem[];
  keepsRemaining: number;
  cutsRemaining: number;
  decisions: Record<string, KeepCutDecision>;
  hasActedCurrentTurn: boolean;
  votedForPlayerId?: string;
}

export interface RoomConfig {
  mode: GameMode;
  targetPlayerCount: number;
  categoryPrompt: string;
  totalPoolSize: number;
  itemsPerPlayer: number;
  startingBudget: number;
  minBidIncrement: number;
  maxBidIncrement?: number;
  minBasePrice: number;
  turnTimerSeconds: number;
  keepOrCutTotal: number;
}

export interface ActivityLogEntry {
  id: string;
  text: string;
  timestamp: number;
}

export interface RoomDocument {
  code: string;
  phase: RoomPhase;
  config: RoomConfig;
  players: Record<string, PlayerState>;
  pool: PoolItem[];
  currentItemIndex: number;
  loopRound: number;
  activeSubCategoryIndex: number;
  currentBid: number;
  highestBidderId: string | null;
  passedPlayerIds: string[];
  turnDeadline: number | null;
  activityLog: ActivityLogEntry[];
  updatedAt: number;
}