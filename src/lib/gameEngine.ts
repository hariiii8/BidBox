import {
  RoomDocument,
  RoomConfig,
  PlayerState,
  PoolItem,
  MOVIE_SUB_CATEGORIES,
} from "@/types/game";
import { generateId, generateRoomCode, AVATAR_POOL } from "@/lib/id";

export function computeRequiredPoolSize(config: RoomConfig, activePlayerCount?: number): number {
  const n = Math.max(2, activePlayerCount ?? config.targetPlayerCount ?? 2);
  if (config.mode === "custom_auction") {
    const slots = Math.max(1, config.itemsPerPlayer || 5);
    return n * slots + n;
  }
  if (config.mode === "movie_crew") {
    return 6 * (n + 1);
  }
  const evenTotal = Math.max(2, config.keepOrCutTotal || 8);
  return evenTotal % 2 === 0 ? evenTotal : evenTotal + 1;
}

export function createDefaultConfig(): RoomConfig {
  return {
    mode: "custom_auction",
    categoryPrompt: "Tamil Cinema Legends",
    targetPlayerCount: 2,
    totalPoolSize: 12,
    itemsPerPlayer: 5,
    startingBudget: 1000,
    minBidIncrement: 10,
    maxBidIncrement: 200,
    minBasePrice: 20,
    turnTimerSeconds: 15,
    keepOrCutTotal: 8,
  };
}

export function createInitialRoom(hostName: string, avatar?: string): { room: RoomDocument; hostId: string } {
  const hostId = generateId("player");
  const config = createDefaultConfig();
  const now = Date.now();
  const host: PlayerState = {
    id: hostId,
    name: hostName.trim() || "Host",
    avatar: avatar || AVATAR_POOL[0],
    isHost: true,
    joinedAt: now,
    budget: config.startingBudget,
    purchasedItems: [],
    keepsRemaining: 0,
    cutsRemaining: 0,
    decisions: {},
    hasActedCurrentTurn: false,
    votedForPlayerId: undefined,
  };

  return {
    hostId,
    room: {
      code: generateRoomCode(),
      phase: "lobby",
      config,
      players: { [hostId]: host },
      pool: [],
      currentItemIndex: 0,
      loopRound: 1,
      activeSubCategoryIndex: 0,
      currentBid: 0,
      highestBidderId: null,
      passedPlayerIds: [],
      turnDeadline: null,
      activityLog: [],
      updatedAt: now,
    },
  };
}

export function addPlayerToRoom(
  room: RoomDocument,
  name: string,
  avatar?: string
): { room: RoomDocument; playerId: string } {
  if (room.phase !== "lobby") throw new Error("Match already in progress.");
  const maxPlayers = Math.max(2, room.config.targetPlayerCount || 8);
  if (Object.keys(room.players).length >= maxPlayers) {
    throw new Error(`Room is full (${maxPlayers} players max).`);
  }
  const playerId = generateId("player");
  const idx = Object.keys(room.players).length;
  const player: PlayerState = {
    id: playerId,
    name: name.trim() || `Player ${idx + 1}`,
    avatar: avatar || AVATAR_POOL[idx % AVATAR_POOL.length],
    isHost: false,
    joinedAt: Date.now(),
    budget: room.config.startingBudget,
    purchasedItems: [],
    keepsRemaining: 0,
    cutsRemaining: 0,
    decisions: {},
    hasActedCurrentTurn: false,
    votedForPlayerId: undefined,
  };
  return {
    playerId,
    room: {
      ...room,
      players: { ...room.players, [playerId]: player },
      updatedAt: Date.now(),
    },
  };
}

export function updateRoomConfig(room: RoomDocument, patch: Partial<RoomConfig>): RoomDocument {
  const nextConfig: RoomConfig = { ...room.config, ...patch };
  if (nextConfig.keepOrCutTotal % 2 !== 0) {
    nextConfig.keepOrCutTotal += 1;
  }
  const connectedCount = Object.keys(room.players).length;
  const effectiveN = Math.max(2, nextConfig.targetPlayerCount || connectedCount);
  nextConfig.totalPoolSize = computeRequiredPoolSize(nextConfig, effectiveN);

  const players: Record<string, PlayerState> = {};
  for (const [id, p] of Object.entries(room.players)) {
    players[id] = { ...p, budget: nextConfig.startingBudget };
  }
  return { ...room, config: nextConfig, players, updatedAt: Date.now() };
}

export function validateStartMatch(room: RoomDocument): { valid: boolean; reason?: string } {
  const playerCount = Object.keys(room.players).length;
  if (playerCount < 2) return { valid: false, reason: "Need at least 2 real players to start." };
  if (room.pool.length === 0) return { valid: false, reason: "Generate or paste a list first." };

  const required = computeRequiredPoolSize(room.config, playerCount);
  if (room.config.mode === "custom_auction") {
    if (room.pool.length < required) {
      return {
        valid: false,
        reason: `Deck needs ${required} cards (${playerCount} × ${room.config.itemsPerPlayer} + ${playerCount} extra).`,
      };
    }
  } else if (room.config.mode === "movie_crew") {
    if (room.pool.length < required) {
      return {
        valid: false,
        reason: `Movie Crew needs ${required} cards (${playerCount + 1} per category × 6).`,
      };
    }
  } else if (room.config.mode === "keep_or_cut") {
    if (room.pool.length < 2 || room.pool.length % 2 !== 0) {
      return { valid: false, reason: "Keep or Cut requires an even number of cards (minimum 2)." };
    }
  }
  return { valid: true };
}

export function startMatch(room: RoomDocument): RoomDocument {
  const check = validateStartMatch(room);
  if (!check.valid) throw new Error(check.reason || "Cannot start match.");

  const playerCount = Object.keys(room.players).length;
  const exactPoolCount = computeRequiredPoolSize(room.config, playerCount);
  const slicedPool = room.pool.slice(0, exactPoolCount);

  const minSafeBudget = Math.max(10, room.config.minBasePrice * Math.max(1, room.config.itemsPerPlayer));
  const safeStartingBudget =
    !room.config.startingBudget || room.config.startingBudget < minSafeBudget
      ? Math.max(1000, minSafeBudget)
      : room.config.startingBudget;

  const half = Math.floor(slicedPool.length / 2);
  const players: Record<string, PlayerState> = {};
  for (const [id, p] of Object.entries(room.players)) {
    players[id] = {
      ...p,
      budget: safeStartingBudget,
      purchasedItems: [],
      keepsRemaining: half,
      cutsRemaining: half,
      decisions: {},
      hasActedCurrentTurn: false,
      votedForPlayerId: undefined,
    };
  }

  const pool: PoolItem[] = slicedPool.map((item) => ({
    ...item,
    status: "pending",
    soldToPlayerId: undefined,
    soldPrice: undefined,
  }));

  return {
    ...room,
    config: { ...room.config, startingBudget: safeStartingBudget, totalPoolSize: exactPoolCount },
    phase: "playing",
    players,
    pool,
    currentItemIndex: 0,
    loopRound: 1,
    activeSubCategoryIndex: 0,
    currentBid: 0,
    highestBidderId: null,
    passedPlayerIds: [],
    turnDeadline: room.config.mode === "keep_or_cut" ? null : Date.now() + room.config.turnTimerSeconds * 1000,
    updatedAt: Date.now(),
  };
}

export function getPlayerMaxAllowedBid(room: RoomDocument, playerId: string): number {
  const p = room.players[playerId];
  if (!p) return 0;
  const maxSlots = room.config.mode === "movie_crew" ? 6 : room.config.itemsPerPlayer;
  const remainingAfterThis = Math.max(0, maxSlots - p.purchasedItems.length - 1);
  return Math.max(0, p.budget - remainingAfterThis * room.config.minBasePrice);
}

function isPlayerEligibleForCurrentAuction(room: RoomDocument, player: PlayerState): boolean {
  const currentItem = room.pool[room.currentItemIndex];
  if (!currentItem) return false;
  if (room.config.mode === "movie_crew") {
    const role = MOVIE_SUB_CATEGORIES[room.activeSubCategoryIndex]?.key;
    return !player.purchasedItems.some((i) => i.subCategory === role);
  }
  return player.purchasedItems.length < room.config.itemsPerPlayer;
}

export function canAnyOpponentOutbid(room: RoomDocument): boolean {
  const nextMinBid =
    room.highestBidderId === null
      ? room.config.minBasePrice
      : room.currentBid + room.config.minBidIncrement;

  return Object.values(room.players).some(
    (other) =>
      other.id !== room.highestBidderId &&
      isPlayerEligibleForCurrentAuction(room, other) &&
      !room.passedPlayerIds.includes(other.id) &&
      getPlayerMaxAllowedBid(room, other.id) >= nextMinBid
  );
}

export function placeBid(room: RoomDocument, playerId: string, amount: number): RoomDocument {
  const p = room.players[playerId];
  if (!p) throw new Error("Player not found.");
  if (!isPlayerEligibleForCurrentAuction(room, p)) throw new Error("Your roster slot is already filled.");
  if (room.passedPlayerIds.includes(playerId)) throw new Error("You already passed this item.");

  const minRequired =
    room.highestBidderId === null
      ? room.config.minBasePrice
      : room.currentBid + room.config.minBidIncrement;
  if (amount < minRequired) throw new Error(`Minimum bid is ${minRequired}.`);

  if (room.highestBidderId !== null && room.config.maxBidIncrement && room.config.maxBidIncrement > 0) {
    const maxAllowedStep = room.currentBid + room.config.maxBidIncrement;
    if (amount > maxAllowedStep) {
      throw new Error(`Max increment is +${room.config.maxBidIncrement} (up to ${maxAllowedStep}).`);
    }
  }

  const maxAllowed = getPlayerMaxAllowedBid(room, playerId);
  if (amount > maxAllowed) throw new Error(`Max safe bid is ${maxAllowed}.`);

  const provisional: RoomDocument = {
    ...room,
    currentBid: amount,
    highestBidderId: playerId,
    updatedAt: Date.now(),
  };

  // If no opponent is eligible or able to afford the next bid step, snap countdown to 3 seconds
  const opponentCanCounter = canAnyOpponentOutbid(provisional);
  const nextDeadline = opponentCanCounter
    ? Date.now() + room.config.turnTimerSeconds * 1000
    : Date.now() + 3000;

  return {
    ...provisional,
    turnDeadline: nextDeadline,
  };
}

export function passTurn(room: RoomDocument, playerId: string): RoomDocument {
  if (room.highestBidderId === playerId) throw new Error("Current high bidder cannot pass.");
  const passed = room.passedPlayerIds.includes(playerId)
    ? room.passedPlayerIds
    : [...room.passedPlayerIds, playerId];

  const nextRoom: RoomDocument = { ...room, passedPlayerIds: passed, updatedAt: Date.now() };
  const activeBidders = Object.values(nextRoom.players).filter(
    (p) => isPlayerEligibleForCurrentAuction(nextRoom, p) && !passed.includes(p.id)
  );

  if (nextRoom.highestBidderId === null && activeBidders.length === 0) {
    return resolveCurrentAuctionItem(nextRoom);
  }
  if (nextRoom.highestBidderId !== null && (!canAnyOpponentOutbid(nextRoom) || activeBidders.length <= 1)) {
    return {
      ...nextRoom,
      turnDeadline: Math.min(nextRoom.turnDeadline || Date.now() + 3000, Date.now() + 3000),
    };
  }
  return nextRoom;
}

export function resolveCurrentAuctionItem(room: RoomDocument): RoomDocument {
  const pool = [...room.pool];
  const current = pool[room.currentItemIndex];
  if (!current) return { ...room, phase: "results", turnDeadline: null, updatedAt: Date.now() };

  const players: Record<string, PlayerState> = { ...room.players };
  if (room.highestBidderId && players[room.highestBidderId]) {
    const winner = players[room.highestBidderId];
    const soldItem: PoolItem = {
      ...current,
      status: "sold",
      soldToPlayerId: winner.id,
      soldPrice: room.currentBid,
    };
    pool[room.currentItemIndex] = soldItem;
    players[winner.id] = {
      ...winner,
      budget: Math.max(0, winner.budget - room.currentBid),
      purchasedItems: [...winner.purchasedItems, soldItem],
    };
  } else {
    pool[room.currentItemIndex] = { ...current, status: "unsold" };
  }

  const allPlayers = Object.values(players);

  if (room.config.mode === "movie_crew") {
    const role = MOVIE_SUB_CATEGORIES[room.activeSubCategoryIndex]?.key;
    const roleComplete = allPlayers.every((p) => p.purchasedItems.some((i) => i.subCategory === role));

    if (roleComplete) {
      const nextSubIdx = room.activeSubCategoryIndex + 1;
      if (nextSubIdx >= MOVIE_SUB_CATEGORIES.length) {
        return { ...room, players, pool, phase: "results", turnDeadline: null, updatedAt: Date.now() };
      }
      const nextRole = MOVIE_SUB_CATEGORIES[nextSubIdx].key;
      const firstIdx = pool.findIndex((i) => i.subCategory === nextRole && i.status !== "sold");
      if (firstIdx === -1) {
        return { ...room, players, pool, phase: "results", turnDeadline: null, updatedAt: Date.now() };
      }
      return {
        ...room,
        players,
        pool,
        activeSubCategoryIndex: nextSubIdx,
        currentItemIndex: firstIdx,
        currentBid: 0,
        highestBidderId: null,
        passedPlayerIds: [],
        turnDeadline: Date.now() + room.config.turnTimerSeconds * 1000,
        updatedAt: Date.now(),
      };
    }

    const nextIdx = pool.findIndex(
      (i, idx) => idx > room.currentItemIndex && i.subCategory === role && i.status === "pending"
    );
    if (nextIdx !== -1) {
      return {
        ...room,
        players,
        pool,
        currentItemIndex: nextIdx,
        currentBid: 0,
        highestBidderId: null,
        passedPlayerIds: [],
        turnDeadline: Date.now() + room.config.turnTimerSeconds * 1000,
        updatedAt: Date.now(),
      };
    }

    const loopedPool = pool.map((i) =>
      i.subCategory === role && i.status === "unsold" ? { ...i, status: "pending" as const } : i
    );
    const loopIdx = loopedPool.findIndex((i) => i.subCategory === role && i.status === "pending");
    if (loopIdx === -1) {
      return { ...room, players, pool: loopedPool, phase: "results", turnDeadline: null, updatedAt: Date.now() };
    }
    return {
      ...room,
      players,
      pool: loopedPool,
      loopRound: room.loopRound + 1,
      currentItemIndex: loopIdx,
      currentBid: 0,
      highestBidderId: null,
      passedPlayerIds: [],
      turnDeadline: Date.now() + room.config.turnTimerSeconds * 1000,
      updatedAt: Date.now(),
    };
  }

  const allFull = allPlayers.every((p) => p.purchasedItems.length >= room.config.itemsPerPlayer);
  if (allFull) {
    return { ...room, players, pool, phase: "results", turnDeadline: null, updatedAt: Date.now() };
  }

  const nextPending = pool.findIndex((i, idx) => idx > room.currentItemIndex && i.status === "pending");
  if (nextPending !== -1) {
    return {
      ...room,
      players,
      pool,
      currentItemIndex: nextPending,
      currentBid: 0,
      highestBidderId: null,
      passedPlayerIds: [],
      turnDeadline: Date.now() + room.config.turnTimerSeconds * 1000,
      updatedAt: Date.now(),
    };
  }

  const loopedPool = pool.map((i) => (i.status === "unsold" ? { ...i, status: "pending" as const } : i));
  const loopStart = loopedPool.findIndex((i) => i.status === "pending");
  if (loopStart === -1) {
    return { ...room, players, pool: loopedPool, phase: "results", turnDeadline: null, updatedAt: Date.now() };
  }

  return {
    ...room,
    players,
    pool: loopedPool,
    loopRound: room.loopRound + 1,
    currentItemIndex: loopStart,
    currentBid: 0,
    highestBidderId: null,
    passedPlayerIds: [],
    turnDeadline: Date.now() + room.config.turnTimerSeconds * 1000,
    updatedAt: Date.now(),
  };
}

export function submitKeepOrCutChoice(
  room: RoomDocument,
  playerId: string,
  choice: "keep" | "cut"
): RoomDocument {
  const current = room.pool[room.currentItemIndex];
  const p = room.players[playerId];
  if (!current || !p) throw new Error("Invalid state.");
  if (p.decisions[current.id] || p.hasActedCurrentTurn) throw new Error("Choice already locked.");
  if (choice === "keep" && p.keepsRemaining <= 0) throw new Error("No Keeps left.");
  if (choice === "cut" && p.cutsRemaining <= 0) throw new Error("No Cuts left.");

  const nextKeeps = choice === "keep" ? p.keepsRemaining - 1 : p.keepsRemaining;
  const nextCuts = choice === "cut" ? p.cutsRemaining - 1 : p.cutsRemaining;

  const updatedDecisions = {
    ...p.decisions,
    [current.id]: { choice, autoAssigned: false },
  };

  if (nextKeeps === 0 || nextCuts === 0) {
    const forced: "keep" | "cut" = nextKeeps === 0 ? "cut" : "keep";
    for (let idx = room.currentItemIndex + 1; idx < room.pool.length; idx++) {
      const futureItem = room.pool[idx];
      if (!updatedDecisions[futureItem.id]) {
        updatedDecisions[futureItem.id] = { choice: forced, autoAssigned: true };
      }
    }
  }

  const players: Record<string, PlayerState> = {
    ...room.players,
    [playerId]: {
      ...p,
      keepsRemaining: nextKeeps === 0 || nextCuts === 0 ? 0 : nextKeeps,
      cutsRemaining: nextKeeps === 0 || nextCuts === 0 ? 0 : nextCuts,
      decisions: updatedDecisions,
      hasActedCurrentTurn: true,
    },
  };

  const everyoneActed = Object.values(players).every(
    (pl) => pl.hasActedCurrentTurn || Boolean(pl.decisions[current.id])
  );

  if (!everyoneActed) {
    return { ...room, players, updatedAt: Date.now() };
  }

  const nextIndex = room.currentItemIndex + 1;
  if (nextIndex >= room.pool.length) {
    return { ...room, players, phase: "results", updatedAt: Date.now() };
  }

  const nextItem = room.pool[nextIndex];
  const resetPlayers: Record<string, PlayerState> = {};
  for (const [id, pl] of Object.entries(players)) {
    resetPlayers[id] = {
      ...pl,
      hasActedCurrentTurn: Boolean(pl.decisions[nextItem.id]),
    };
  }

  return {
    ...room,
    players: resetPlayers,
    currentItemIndex: nextIndex,
    updatedAt: Date.now(),
  };
}

export function submitPeerVote(
  room: RoomDocument,
  voterId: string,
  candidateId: string
): RoomDocument {
  if (voterId === candidateId || !room.players[voterId] || !room.players[candidateId]) return room;
  return {
    ...room,
    players: {
      ...room.players,
      [voterId]: { ...room.players[voterId], votedForPlayerId: candidateId },
    },
    updatedAt: Date.now(),
  };
}

export interface PlayerStanding {
  player: PlayerState;
  votes: number;
  totalSpent: number;
  rosterPoints: number;
  finalScore: number;
  keptItems: { item: PoolItem; autoAssigned: boolean }[];
  cutItems: { item: PoolItem; autoAssigned: boolean }[];
}

export function computeResultsSummary(room: RoomDocument): { standings: PlayerStanding[] } {
  const allPlayers = Object.values(room.players);
  const voteCounts: Record<string, number> = {};
  for (const p of allPlayers) {
    if (p.votedForPlayerId) {
      voteCounts[p.votedForPlayerId] = (voteCounts[p.votedForPlayerId] || 0) + 1;
    }
  }

  const standings: PlayerStanding[] = allPlayers.map((player) => {
    const totalSpent = player.purchasedItems.reduce((sum, i) => sum + (i.soldPrice || 0), 0);
    const keptItems: { item: PoolItem; autoAssigned: boolean }[] = [];
    const cutItems: { item: PoolItem; autoAssigned: boolean }[] = [];
    for (const item of room.pool) {
      const dec = player.decisions[item.id];
      if (dec?.choice === "keep") keptItems.push({ item, autoAssigned: dec.autoAssigned });
      else if (dec?.choice === "cut") cutItems.push({ item, autoAssigned: dec.autoAssigned });
    }
    const activeItems =
      room.config.mode === "keep_or_cut"
        ? keptItems.map((k) => k.item)
        : player.purchasedItems;
    const rosterPoints = activeItems.reduce((sum, item) => sum + (item.pointValue ?? 75), 0);
    const votes = voteCounts[player.id] || 0;
    const finalScore = rosterPoints + votes * 5;
    return {
      player,
      votes,
      totalSpent,
      rosterPoints,
      finalScore,
      keptItems,
      cutItems,
    };
  });

  standings.sort(
    (a, b) =>
      b.finalScore - a.finalScore ||
      b.rosterPoints - a.rosterPoints ||
      b.player.budget - a.player.budget
  );
  return { standings };
}

export function returnToLobby(room: RoomDocument): RoomDocument {
  const players: Record<string, PlayerState> = {};
  for (const [id, p] of Object.entries(room.players)) {
    players[id] = {
      ...p,
      budget: room.config.startingBudget,
      purchasedItems: [],
      keepsRemaining: 0,
      cutsRemaining: 0,
      decisions: {},
      hasActedCurrentTurn: false,
      votedForPlayerId: undefined,
    };
  }
  return {
    ...room,
    phase: "lobby",
    players,
    pool: [],
    currentItemIndex: 0,
    loopRound: 1,
    activeSubCategoryIndex: 0,
    currentBid: 0,
    highestBidderId: null,
    passedPlayerIds: [],
    turnDeadline: null,
    updatedAt: Date.now(),
  };
}