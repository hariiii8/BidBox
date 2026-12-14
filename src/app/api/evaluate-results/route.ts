import { GameMode, PlayerState, PoolItem } from "@/types/game";

export interface EvaluatedItemScore {
  itemId: string;
  rating: number;
  source: string;
  note: string;
}

export interface EvaluatedPlayerRank {
  playerId: string;
  rank: number;
  aiScore: number;
  finalScore: number;
  archetypeTitle: string;
  verdict: string;
  itemScores: Record<string, EvaluatedItemScore>;
}

async function fetchExternalMediaMetrics(
  items: PoolItem[],
  omdbKey?: string,
  tmdbKey?: string
): Promise<Record<string, { rating: number; source: string }>> {
  const results: Record<string, { rating: number; source: string }> = {};
  if (!omdbKey && !tmdbKey) return results;

  await Promise.all(
    items.map(async (item) => {
      const cleanTitle = item.title.replace(/\s*\(.*?\)\s*/g, "").trim();
      if (!cleanTitle) return;

      if (omdbKey) {
        try {
          const res = await fetch(
            `https://www.omdbapi.com/?t=${encodeURIComponent(cleanTitle)}&apikey=${encodeURIComponent(omdbKey)}`
          );
          if (res.ok) {
            const data = await res.json();
            const imdb = parseFloat(data?.imdbRating);
            if (!Number.isNaN(imdb) && imdb > 0) {
              results[item.id] = { rating: Number(imdb.toFixed(1)), source: `IMDb ${imdb.toFixed(1)}` };
              return;
            }
          }
        } catch {}
      }

      if (tmdbKey) {
        try {
          const isBearer = tmdbKey.length > 40;
          const url = isBearer
            ? `https://api.themoviedb.org/3/search/multi?query=${encodeURIComponent(cleanTitle)}`
            : `https://api.themoviedb.org/3/search/multi?api_key=${encodeURIComponent(tmdbKey)}&query=${encodeURIComponent(cleanTitle)}`;
          const res = await fetch(url, {
            headers: isBearer ? { Authorization: `Bearer ${tmdbKey}` } : undefined,
          });
          if (res.ok) {
            const data = await res.json();
            const hit = Array.isArray(data?.results) ? data.results[0] : null;
            if (hit) {
              if (hit.media_type === "person" && typeof hit.popularity === "number") {
                const scaled = Math.min(9.8, Math.max(6.5, 6.5 + Math.log10(hit.popularity + 1) * 1.65));
                results[item.id] = { rating: Number(scaled.toFixed(1)), source: `TMDB Pop ${scaled.toFixed(1)}` };
              } else if (typeof hit.vote_average === "number" && hit.vote_average > 0) {
                const score = Number(hit.vote_average.toFixed(1));
                results[item.id] = { rating: score, source: `TMDB ${score}` };
              }
            }
          }
        } catch {}
      }
    })
  );

  return results;
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const mode = body.mode as GameMode;
    const categoryPrompt = String(body.categoryPrompt || "Pop Culture").trim();
    const startingBudget = Math.max(1, Number(body.startingBudget) || 1000);
    const players = Object.values(body.players || {}) as PlayerState[];
    const pool = (Array.isArray(body.pool) ? body.pool : []) as PoolItem[];
    const clientApiKey = String(body.clientApiKey || process.env.GEMINI_API_KEY || "").trim();
    const omdbKey = String(process.env.OMDB_API_KEY || "").trim();
    const tmdbKey = String(process.env.TMDB_API_KEY || "").trim();

    if (players.length === 0) {
      return Response.json({ rankings: [], error: "No players to evaluate" }, { status: 400 });
    }

    const playerLineups = players.map((p) => {
      const activeItems =
        mode === "keep_or_cut"
          ? pool.filter((item) => p.decisions?.[item.id]?.choice === "keep")
          : p.purchasedItems || [];
      const totalSpent = activeItems.reduce((sum, i) => sum + (i.soldPrice || 0), 0);
      return {
        playerId: p.id,
        playerName: p.name,
        budgetRemaining: p.budget,
        totalSpent,
        startingBudget,
        items: activeItems.map((i) => ({
          id: i.id,
          title: i.title,
          subtitle: i.subtitle,
          subCategory: i.subCategory || null,
          soldPrice: i.soldPrice || 0,
        })),
      };
    });

    const uniqueItemsMap = new Map<string, PoolItem>();
    for (const item of pool) uniqueItemsMap.set(item.id, item);
    const externalMetrics = await fetchExternalMediaMetrics(
      Array.from(uniqueItemsMap.values()),
      omdbKey || undefined,
      tmdbKey || undefined
    );

    if (clientApiKey) {
      const prompt = `You are an objective, expert draft judge evaluating a multiplayer party game.
Theme/Category: "${categoryPrompt}"
Game Mode: "${mode}"
Real External IMDb/TMDB Data (use these exact ratings where present): ${JSON.stringify(externalMetrics)}
Player Lineups: ${JSON.stringify(playerLineups)}

Evaluate each player's drafted lineup fairly based on:
1. Real-world acclaim, IMDb/TMDB ratings, popularity, and star power (50%).
2. Lineup synergy, balance, and fit with "${categoryPrompt}" (35%).
3. Budget efficiency / value for points spent (15%, ignore for keep_or_cut).

Return ONLY valid JSON with exact structure:
{
  "evaluations": [
    {
      "playerId": "exact playerId",
      "aiScore": 88,
      "archetypeTitle": "Short 2-3 word lineup badge",
      "verdict": "One punchy sentence explaining why this lineup earned its score.",
      "items": [
        {
          "itemId": "exact item id",
          "rating": 8.9,
          "note": "3-5 word reason"
        }
      ]
    }
  ]
}`;

      const models = ["gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-2.5-flash"];
      for (const model of models) {
        try {
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(clientApiKey)}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: { responseMimeType: "application/json", temperature: 0.4 },
              }),
            }
          );

          if (!res.ok) continue;

          const data = await res.json();
          const rawText = String(data?.candidates?.[0]?.content?.parts?.[0]?.text || "{}")
            .replace(/```json|```/gi, "")
            .trim();
          const parsed = JSON.parse(rawText);
          const evals = Array.isArray(parsed.evaluations) ? parsed.evaluations : [];

          if (evals.length > 0) {
            const rankings = buildFinalLeaderboard(players, playerLineups, evals, externalMetrics, true);
            return Response.json({ rankings, source: Object.keys(externalMetrics).length > 0 ? "IMDb/TMDB + Gemini AI" : "Gemini AI Judge" });
          }
        } catch {}
      }
    }

    const fallbackEvals = playerLineups.map((pl) => {
      const itemEntries = pl.items.map((it) => {
        const ext = externalMetrics[it.id];
        const baseScore = ext
          ? ext.rating
          : Number((7.2 + ((it.title.length * 7 + it.subtitle.length * 3) % 24) / 10).toFixed(1));
        return {
          itemId: it.id,
          rating: Math.min(9.9, baseScore),
          note: ext ? ext.source : "Strong roster pick",
        };
      });

      const avgItem =
        itemEntries.length > 0
          ? itemEntries.reduce((s, x) => s + x.rating, 0) / itemEntries.length
          : 5.0;
      const efficiencyBonus =
        mode === "keep_or_cut" ? 6 : Math.min(10, Math.round((pl.budgetRemaining / startingBudget) * 10));
      const aiScore = Math.min(99, Math.max(40, Math.round(avgItem * 9 + efficiencyBonus)));

      return {
        playerId: pl.playerId,
        aiScore,
        archetypeTitle: aiScore >= 85 ? "Blockbuster Lineup" : aiScore >= 75 ? "Balanced Contender" : "Dark Horse Squad",
        verdict:
          mode === "keep_or_cut"
            ? `Curated a ${avgItem.toFixed(1)}/10 average hand across ${pl.items.length} kept picks.`
            : `Averaged ${avgItem.toFixed(1)}/10 per pick with ${pl.budgetRemaining} pts left in reserve.`,
        items: itemEntries,
      };
    });

    const rankings = buildFinalLeaderboard(players, playerLineups, fallbackEvals, externalMetrics, false);
    return Response.json({
      rankings,
      source: Object.keys(externalMetrics).length > 0 ? "IMDb/TMDB Ratings" : "Smart Roster Evaluator",
    });
  } catch {
    return Response.json({ rankings: [], error: "Evaluation failed" }, { status: 400 });
  }
}

function buildFinalLeaderboard(
  players: PlayerState[],
  playerLineups: { playerId: string; budgetRemaining: number; items: { id: string }[] }[],
  evals: Record<string, unknown>[],
  externalMetrics: Record<string, { rating: number; source: string }>,
  usedGemini: boolean
): EvaluatedPlayerRank[] {
  const voteCounts: Record<string, number> = {};
  for (const p of players) {
    if (p.votedForPlayerId) {
      voteCounts[p.votedForPlayerId] = (voteCounts[p.votedForPlayerId] || 0) + 1;
    }
  }

  const combined: EvaluatedPlayerRank[] = players.map((p) => {
    const found = evals.find((e) => String(e.playerId) === p.id) || {};
    const lineup = playerLineups.find((l) => l.playerId === p.id);
    const aiScore = Math.min(100, Math.max(1, Number(found.aiScore) || 75));
    const votes = voteCounts[p.id] || 0;
    const finalScore = aiScore + votes * 5;

    const itemScores: Record<string, EvaluatedItemScore> = {};
    const rawItemList = Array.isArray(found.items) ? (found.items as Record<string, unknown>[]) : [];

    for (const it of lineup?.items || []) {
      const ext = externalMetrics[it.id];
      const aiItem = rawItemList.find((x) => String(x.itemId) === it.id);
      const rating = ext
        ? ext.rating
        : Math.min(10, Math.max(1, Number(aiItem?.rating) || 7.8));
      itemScores[it.id] = {
        itemId: it.id,
        rating: Number(rating.toFixed(1)),
        source: ext ? ext.source : usedGemini ? `AI ${rating.toFixed(1)}/10` : `${rating.toFixed(1)}/10`,
        note: String(aiItem?.note || (ext ? "Verified rating" : "Solid fit")),
      };
    }

    return {
      playerId: p.id,
      rank: 1,
      aiScore,
      finalScore,
      archetypeTitle: String(found.archetypeTitle || "All-Star Squad"),
      verdict: String(found.verdict || "Well-rounded roster built under pressure."),
      itemScores,
    };
  });

  combined.sort((a, b) => {
    if (b.finalScore !== a.finalScore) return b.finalScore - a.finalScore;
    const pA = players.find((x) => x.id === a.playerId)?.budget || 0;
    const pB = players.find((x) => x.id === b.playerId)?.budget || 0;
    return pB - pA;
  });

  return combined.map((entry, idx) => ({
    ...entry,
    rank: idx + 1,
  }));
}
