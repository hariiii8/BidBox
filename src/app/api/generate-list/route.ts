import { GameMode, MOVIE_SUB_CATEGORIES, PoolItem } from "@/types/game";
import { generateId } from "@/lib/id";
import { generateFromBuiltInPacks } from "@/lib/curatedPacks";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const mode = body.mode as GameMode;
    const categoryPrompt = String(body.categoryPrompt || "").trim();
    const exactCount = Math.max(1, Number(body.exactCount) || 8);
    const playerCount = Math.max(2, Number(body.playerCount) || 2);
    const apiKey = String(body.clientApiKey || process.env.GEMINI_API_KEY || "").trim();

    if (apiKey) {
      const perRole = playerCount + 1;
      const roleNote =
        mode === "movie_crew"
          ? `Return strictly ${perRole} items for EACH subCategory (${MOVIE_SUB_CATEGORIES.map((r) => r.key).join(", ")}), totaling ${exactCount} items.`
          : `Return strictly ${exactCount} unique items.`;

      const prompt = `Generate a party draft list for theme "${categoryPrompt || "Pop Culture"}". ${roleNote} Return valid JSON only with shape: {"items":[{"title":"string","subtitle":"string","contextTag":"string","subCategory":"optional string"}]}.`;

      for (let attempt = 0; attempt < 2; attempt++) {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { responseMimeType: "application/json", temperature: 0.85 },
            }),
          }
        );

        if (res.ok) {
          const data = await res.json();
          const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
          const parsed = JSON.parse(rawText);
          const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
          if (rawItems.length === exactCount) {
            const items: PoolItem[] = rawItems.map((entry: Record<string, unknown>) => ({
              id: generateId("item"),
              title: String(entry.title || "Item").trim(),
              subtitle: String(entry.subtitle || "").trim(),
              contextTag: String(entry.contextTag || "").trim(),
              subCategory: entry.subCategory ? (String(entry.subCategory) as PoolItem["subCategory"]) : undefined,
              status: "pending",
            }));
            return Response.json({ items, source: "gemini" });
          }
        }
      }
    }

    const fallbackItems = generateFromBuiltInPacks({
      mode,
      categoryPrompt,
      exactCount,
      playerCount,
    });
    return Response.json({ items: fallbackItems, source: "built-in" });
  } catch {
    return Response.json({ items: [], error: "Invalid request" }, { status: 400 });
  }
}