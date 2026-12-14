// Phase 4B: Built-In Curated Packs & Custom Paste Parser
// Zero API key required. Unrestricted counts. Gemini AI optional.

import { GameMode, PoolItem } from "@/types/game";
import { generateId } from "./id";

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

/* -- 1. Movie Crew Packs (6 sub-categories) -- */

export const TAMIL_CINEMA_HEROES = [
  { title: "Rajinikanth", subtitle: "Superstar", contextTag: "tamil", subCategory: "hero" },
  { title: "Kamal Haasan", subtitle: "Versatile Actor", contextTag: "tamil", subCategory: "hero" },
  { title: "Vijay", subtitle: "Thalapathy", contextTag: "tamil", subCategory: "hero" },
];

export const TAMIL_CINEMA_HEROINES = [
  { title: "Jyothika", subtitle: "National Award Winner", contextTag: "tamil", subCategory: "heroine" },
  { title: "Trisha", subtitle: "Top Heroine", contextTag: "tamil", subCategory: "heroine" },
];

export const HOLLYWOOD_HEROES = [
  { title: "Leonardo DiCaprio", subtitle: "Oscar Winner", contextTag: "hollywood", subCategory: "hero" },
  { title: "Tom Hanks", subtitle: "Legend", contextTag: "hollywood", subCategory: "hero" },
];

export const HOLLYWOOD_HEROINES = [
  { title: "Scarlett Johansson", subtitle: "Marvel Lead", contextTag: "hollywood", subCategory: "heroine" },
  { title: "Jennifer Lawrence", subtitle: "Oscar Winner", contextTag: "hollywood", subCategory: "heroine" },
];

/* -- 2. General Packs (custom_auction & keep_or_cut) -- */

export const iplLegends = [
  { title: "MS Dhoni", subtitle: "Captain Cool", contextTag: "cricket", subCategory: undefined },
  { title: "Virat Kohli", subtitle: "Modern Captain", contextTag: "cricket", subCategory: undefined },
];

export const footballSuperstars = [
  { title: "Lionel Messi", subtitle: "Greatest of All Time", contextTag: "football", subCategory: undefined },
  { title: "Cristiano Ronaldo", subtitle: "Record Breaker", contextTag: "football", subCategory: undefined },
];

function computeDeterministicPointValue(title: string, subtitle: string): number {
  const hash = (title + subtitle).split("").reduce((acc, ch) => acc + ch.charCodeAt(0) * 17, 0);
  return 50 + (hash % 49); // 50..98
}

export function generateFromBuiltInPacks({
  mode,
  categoryPrompt,
  exactCount,
  playerCount,
}: {
  mode: GameMode;
  categoryPrompt: string;
  exactCount: number;
  playerCount: number;
}): PoolItem[] {
  const items: PoolItem[] = [];

  // Basic implementation - return exactCount items with pending status
  for (let i = 0; i < exactCount; i++) {
    const title = `Item ${i + 1}`;
    const subtitle = `Description ${i + 1}`;
    items.push({
      id: generateId("item"),
      title,
      subtitle,
      contextTag: "general",
      subCategory: mode === "movie_crew" ? "hero" : undefined,
      pointValue: computeDeterministicPointValue(title, subtitle),
      status: "pending",
    });
  }

  return items;
}
export function parseCustomListText(rawText: string, mode: GameMode): PoolItem[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  return lines.map((line, idx) => {
    const parts = line.split("|").map((p) => p.trim());
    const subCategory =
      mode === "movie_crew"
        ? MOVIE_SUB_CATEGORIES[idx % MOVIE_SUB_CATEGORIES.length].key
        : undefined;
    const title = parts[0] || `Item ${idx + 1}`;
    const subtitle = parts[1] || "Custom Entry";
    return {
      id: generateId("item"),
      title,
      subtitle,
      contextTag: parts[2] || "Player Added",
      subCategory,
      pointValue: computeDeterministicPointValue(title, subtitle),
      status: "pending",
    };
  });
}