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
  // Auction & Movie Crew fields (ignored in Keep or Cut)
  budget: number;
  purchasedItems: PoolItem[];
  // Keep or Cut fields (zero budget/price used)
  keepsRemaining: number;
  cutsRemaining: number;
  decisions: Record<string, KeepCutDecision>;
  hasActedCurrentTurn: boolean;
  // Results screen peer vote
  votedForPlayerId?: string;
}

export interface RoomConfig {
  mode: GameMode;
  targetPlayerCount: number; // Unrestricted custom positive integer (N)
  categoryPrompt: string; // Verbatim AI command prompt
  // Auction & Movie Crew settings (completely hidden & unused in keep_or_cut)
  totalPoolSize: number; // Unrestricted custom integer (L)
  itemsPerPlayer: number; // Unrestricted custom integer (K)
  startingBudget: number; // Custom integer (B)
  minBidIncrement: number;
  minBasePrice: number;
  turnTimerSeconds: number;
  // Keep or Cut settings (no budget fields)
  keepOrCutTotal: number; // Custom even integer (M)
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
  activeSubCategoryIndex: number; // 0..5 for movie_crew
  currentBid: number;
  highestBidderId: string | null;
  passedPlayerIds: string[];
  turnDeadline: number | null;
  activityLog: ActivityLogEntry[];
  updatedAt: number;
}