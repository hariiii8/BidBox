import { GameMode, MOVIE_SUB_CATEGORIES, PoolItem } from "@/types/game";
import { generateId } from "@/lib/id";
import { generateFromBuiltInPacks } from "@/lib/curatedPacks";

const SMART_TOPIC_BANKS: Record<string, { title: string; subtitle: string; contextTag: string }[]> = {
  marvel: [
    { title: "Iron Man (Tony Stark)", subtitle: "Genius billionaire · Mark LXXXV Armor", contextTag: "Avengers" },
    { title: "Captain America (Steve Rogers)", subtitle: "Super Soldier · Vibranium Shield", contextTag: "First Avenger" },
    { title: "Thor Odinson", subtitle: "God of Thunder · Stormbreaker & Mjolnir", contextTag: "Asgard" },
    { title: "Spider-Man (Peter Parker)", subtitle: "Friendly Neighborhood Web-Slinger", contextTag: "Queens" },
    { title: "Doctor Strange (Stephen Strange)", subtitle: "Master of the Mystic Arts · Time Stone", contextTag: "Kamar-Taj" },
    { title: "Black Panther (T'Challa)", subtitle: "King of Wakanda · Vibranium Suit", contextTag: "Wakanda" },
    { title: "Scarlet Witch (Wanda Maximoff)", subtitle: "Chaos Magic · Reality Warper", contextTag: "Nexus Being" },
    { title: "Loki Laufeyson", subtitle: "God of Mischief · Keeper of the Multiverse", contextTag: "TVA" },
    { title: "Hulk (Bruce Banner)", subtitle: "Gamma-Powered Avenger · World Breaker", contextTag: "Sakaar" },
    { title: "Black Widow (Natasha Romanoff)", subtitle: "Master Spy & Tactical Assassin", contextTag: "S.H.I.E.L.D." },
    { title: "Deadpool (Wade Wilson)", subtitle: "Merc with a Mouth · Regenerative Healing", contextTag: "X-Force" },
    { title: "Wolverine (Logan)", subtitle: "Adamantium Claws · Mutant Survivor", contextTag: "X-Men" },
    { title: "Thanos", subtitle: "Mad Titan · Infinity Gauntlet", contextTag: "Titan" },
    { title: "Moon Knight (Marc Spector)", subtitle: "Fist of Khonshu · Lunar Avatar", contextTag: "Midnight" },
    { title: "Daredevil (Matt Murdock)", subtitle: "The Man Without Fear · Hell's Kitchen", contextTag: "Defenders" },
    { title: "Magneto (Erik Lehnsherr)", subtitle: "Master of Magnetism · Omega Mutant", contextTag: "Brotherhood" },
  ],
  tamil: [
    { title: "Rajinikanth", subtitle: "Superstar · Baashha / Enthiran", contextTag: "Mass Icon" },
    { title: "Kamal Haasan", subtitle: "Ulaganayagan · Nayakan / Vikram", contextTag: "Method Legend" },
    { title: "Vijay", subtitle: "Thalapathy · Ghilli / Leo", contextTag: "Box Office King" },
    { title: "Ajith Kumar", subtitle: "AK · Mankatha / Vaalee", contextTag: "Cult Swag" },
    { title: "Suriya", subtitle: "Rolex · Soorarai Pottru / Vaaranam Aayiram", contextTag: "Versatile" },
    { title: "Dhanush", subtitle: "Asuran / Vada Chennai", contextTag: "National Award" },
    { title: "Vikram", subtitle: "Chiyaan · Anniyan / Sethu", contextTag: "Transformation" },
    { title: "Vijay Sethupathi", subtitle: "Makkal Selvan · Vikram Vedha / '96", contextTag: "Naturalist" },
    { title: "Sivakarthikeyan", subtitle: "Amaran / Doctor", contextTag: "Entertainer" },
    { title: "Mani Ratnam", subtitle: "Director · Thalapathi / Ponniyin Selvan", contextTag: "Master Auteur" },
    { title: "Vetrimaaran", subtitle: "Director · Vada Chennai / Viduthalai", contextTag: "Raw Realism" },
    { title: "Lokesh Kanagaraj", subtitle: "Director · Kaithi / Vikram (LCU)", contextTag: "Action Universe" },
    { title: "A.R. Rahman", subtitle: "Composer · Roja / Bombay / PS-1", contextTag: "Oscar Maestro" },
    { title: "Anirudh Ravichander", subtitle: "Composer · 3 / Vikram / Jailer", contextTag: "Chartbuster" },
    { title: "Nayanthara", subtitle: "Lady Superstar · Kolamaavu Kokila / Jawan", contextTag: "Powerhouse" },
    { title: "Trisha Krishnan", subtitle: "Kundavai · '96 / Vinnaithaandi Varuvaayaa", contextTag: "Timeless" },
  ],
  ipl: [
    { title: "MS Dhoni", subtitle: "CSK · 5× IPL Champion Captain", contextTag: "Finisher" },
    { title: "Virat Kohli", subtitle: "RCB · 8000+ IPL Runs", contextTag: "Run Machine" },
    { title: "Rohit Sharma", subtitle: "MI · 5× IPL Champion Captain", contextTag: "Hitman" },
    { title: "Jasprit Bumrah", subtitle: "MI · Yorking Death Bowler", contextTag: "Pace Ace" },
    { title: "AB de Villiers", subtitle: "RCB · Mr. 360", contextTag: "Alien" },
    { title: "Suresh Raina", subtitle: "CSK · Mr. IPL", contextTag: "Clutch No.3" },
    { title: "Ravindra Jadeja", subtitle: "CSK · 3D All-Rounder", contextTag: "Sir Jadeja" },
    { title: "Hardik Pandya", subtitle: "MI / GT · Fast-Bowling All-Rounder", contextTag: "Impact" },
    { title: "Rashid Khan", subtitle: "GT / SRH · Mystery Leg-Spinner", contextTag: "Wizard" },
    { title: "Sunil Narine", subtitle: "KKR · Pinch-Hitter & Off-Spinner", contextTag: "MVP" },
    { title: "Andre Russell", subtitle: "KKR · Dre Russ Power Hitter", contextTag: "Muscle" },
    { title: "David Warner", subtitle: "SRH · 3× Orange Cap Winner", contextTag: "Explosive" },
  ],
  hollywood: [
    { title: "Leonardo DiCaprio", subtitle: "Inception / The Wolf of Wall Street", contextTag: "Oscar Winner" },
    { title: "Christian Bale", subtitle: "The Dark Knight / American Psycho", contextTag: "Method" },
    { title: "Christopher Nolan", subtitle: "Oppenheimer / Interstellar", contextTag: "Visionary" },
    { title: "Quentin Tarantino", subtitle: "Pulp Fiction / Inglourious Basterds", contextTag: "Cult Icon" },
    { title: "Robert Downey Jr.", subtitle: "Iron Man / Oppenheimer", contextTag: "Charisma" },
    { title: "Cillian Murphy", subtitle: "Oppenheimer / Peaky Blinders", contextTag: "Intensity" },
    { title: "Tom Cruise", subtitle: "Top Gun: Maverick / Mission: Impossible", contextTag: "Action King" },
    { title: "Scarlett Johansson", subtitle: "Marriage Story / Black Widow", contextTag: "Versatile" },
    { title: "Margot Robbie", subtitle: "Barbie / I, Tonya", contextTag: "Star Power" },
    { title: "Brad Pitt", subtitle: "Fight Club / Once Upon a Time in Hollywood", contextTag: "Classic" },
    { title: "Hans Zimmer", subtitle: "Interstellar / Dune / Gladiator", contextTag: "Score Legend" },
    { title: "Denis Villeneuve", subtitle: "Dune: Part Two / Blade Runner 2049", contextTag: "Sci-Fi Master" },
  ],
  food: [
    { title: "Hyderabadi Dum Biryani", subtitle: "Saffron basmati, caramelized onions & raita", contextTag: "Royal Feast" },
    { title: "Masala Dosa", subtitle: "Crispy fermented crepe with potato podi & sambar", contextTag: "South Classic" },
    { title: "Butter Chicken & Garlic Naan", subtitle: "Velvety tomato makhani gravy", contextTag: "North Icon" },
    { title: "Pani Puri", subtitle: "Crunchy hollow puris with spicy mint-tamarind water", contextTag: "Street King" },
    { title: "Neapolitan Margherita Pizza", subtitle: "Wood-fired sourdough, San Marzano & fior di latte", contextTag: "Italian" },
    { title: "Tonkotsu Ramen", subtitle: "Rich 12-hour pork broth, chashu & jammy egg", contextTag: "Japanese" },
    { title: "Korean Fried Chicken", subtitle: "Double-fried crunch glazed in sweet-spicy gochujang", contextTag: "Crispy" },
    { title: "Shawarma Roll", subtitle: "Spit-roasted garlic toum wrap", contextTag: "Late Night" },
    { title: "Filter Kaapi", subtitle: "Froth-pulled Chikmagalur decoction in brass davara", contextTag: "Aromatic" },
    { title: "Tiramisu", subtitle: "Espresso-soaked savoiardi & mascarpone cream", contextTag: "Dessert" },
  ],
  supercars: [
    { title: "Porsche 911 GT3 RS", subtitle: "4.0L Naturally Aspirated Flat-6 · 9,000 RPM", contextTag: "Track Weapon" },
    { title: "Ferrari LaFerrari", subtitle: "6.3L V12 HY-KERS · 950 HP", contextTag: "Hypercar" },
    { title: "Lamborghini Aventador SVJ", subtitle: "6.5L V12 · ALA Active Aero", contextTag: "V12 Roar" },
    { title: "McLaren P1", subtitle: "3.8L Twin-Turbo V8 Hybrid · 903 HP", contextTag: "Widowmaker" },
    { title: "Bugatti Chiron Super Sport", subtitle: "8.0L Quad-Turbo W16 · 304 mph", contextTag: "Speed King" },
    { title: "Koenigsegg Jesko Absolut", subtitle: "5.0L Twin-Turbo V8 · 1,600 HP", contextTag: "Engineering" },
    { title: "Nissan GT-R Nismo (R35)", subtitle: "3.8L Twin-Turbo V6 · ATTESA AWD", contextTag: "Godzilla" },
    { title: "Pagani Zonda Cinque", subtitle: "7.3L AMG V12 · Carbon-Titanium", contextTag: "Rolling Art" },
    { title: "Aston Martin Valkyrie", subtitle: "6.5L Cosworth V12 · 11,100 RPM", contextTag: "F1 Street" },
    { title: "Lexus LFA", subtitle: "4.8L Yamaha-Tuned V10 Exhaust Symphony", contextTag: "V10 Angel" },
  ],
};

function computeDeterministicPointValue(title: string, subtitle: string): number {
  const hash = (title + subtitle).split("").reduce((acc, ch) => acc + ch.charCodeAt(0) * 17, 0);
  return 50 + (hash % 49); // 50..98
}

function buildSmartFallback(mode: GameMode, categoryPrompt: string, exactCount: number, playerCount: number): PoolItem[] {
  const builtIn = generateFromBuiltInPacks({ mode, categoryPrompt, exactCount, playerCount });
  const looksGeneric = builtIn.some((i) => /^Item \d+$/i.test(i.title.trim()));
  if (!looksGeneric && builtIn.length >= exactCount) {
    return builtIn.slice(0, exactCount);
  }

  const q = categoryPrompt.toLowerCase();
  let bank = SMART_TOPIC_BANKS.tamil;
  if (q.includes("marvel") || q.includes("avengers") || q.includes("mcu") || q.includes("superhero")) bank = SMART_TOPIC_BANKS.marvel;
  else if (q.includes("ipl") || q.includes("cricket")) bank = SMART_TOPIC_BANKS.ipl;
  else if (q.includes("hollywood") || q.includes("oscar") || q.includes("english")) bank = SMART_TOPIC_BANKS.hollywood;
  else if (q.includes("food") || q.includes("biryani") || q.includes("street")) bank = SMART_TOPIC_BANKS.food;
  else if (q.includes("car") || q.includes("supercar") || q.includes("f1")) bank = SMART_TOPIC_BANKS.supercars;
  else {
    bank = [
      ...SMART_TOPIC_BANKS.marvel,
      ...SMART_TOPIC_BANKS.tamil,
      ...SMART_TOPIC_BANKS.ipl,
      ...SMART_TOPIC_BANKS.hollywood,
      ...SMART_TOPIC_BANKS.food,
      ...SMART_TOPIC_BANKS.supercars,
    ];
  }

  const shuffled = [...bank].sort(() => Math.random() - 0.5);
  const items: PoolItem[] = [];
  for (let i = 0; i < exactCount; i++) {
    const pick = shuffled[i % shuffled.length];
    const subCategory =
      mode === "movie_crew"
        ? MOVIE_SUB_CATEGORIES[Math.floor(i / (playerCount + 1)) % MOVIE_SUB_CATEGORIES.length].key
        : undefined;
    items.push({
      id: generateId("item"),
      title: pick.title,
      subtitle: pick.subtitle,
      contextTag: categoryPrompt || pick.contextTag,
      subCategory,
      pointValue: computeDeterministicPointValue(pick.title, pick.subtitle),
      status: "pending",
    });
  }
  return items;
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const mode = body.mode as GameMode;
    const categoryPrompt = String(body.categoryPrompt || "").trim();
    const exactCount = Math.max(1, Number(body.exactCount) || 8);
    const playerCount = Math.max(2, Number(body.playerCount) || 2);
    const apiKey = String(body.clientApiKey || process.env.GEMINI_API_KEY || "").trim();

    let geminiError: string | null = null;

    if (apiKey) {
      const perRole = playerCount + 1;
      const roleNote =
        mode === "movie_crew"
          ? `Return strictly ${perRole} real, famous people/items for EACH subCategory (${MOVIE_SUB_CATEGORIES.map((r) => r.key).join(", ")}), totaling ${exactCount} items.`
          : `Return strictly ${exactCount} real, specific, well-known named items matching "${categoryPrompt}".`;

      const prompt = `Generate a party draft list strictly about "${categoryPrompt || "Tamil Cinema Legends"}". NEVER use generic names like "Item 1" or "Description 1". ${roleNote} Return valid JSON only with shape: {"items":[{"title":"Real Name","subtitle":"Known for / role / detail","contextTag":"Short badge","pointValue":85,"subCategory":"optional string"}]}. For "pointValue", assign an objective integer from 40 to 100 representing the item's true star power, acclaim, and impact in that category.`;

      const models = ["gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-2.5-flash"];

      for (const model of models) {
        try {
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: { responseMimeType: "application/json", temperature: 0.85 },
              }),
            }
          );

          if (!res.ok) {
            const errBody = await res.json().catch(() => ({}));
            geminiError = errBody?.error?.message || `Gemini API error (${res.status})`;
            continue;
          }

          const data = await res.json();
          const rawText = String(data?.candidates?.[0]?.content?.parts?.[0]?.text || "{}")
            .replace(/```json|```/gi, "")
            .trim();
          const parsed = JSON.parse(rawText);
          const rawItems = Array.isArray(parsed.items) ? parsed.items : [];

          if (rawItems.length >= exactCount) {
            const items: PoolItem[] = rawItems.slice(0, exactCount).map((entry: Record<string, unknown>, idx: number) => {
              const title = String(entry.title || "").trim();
              const subtitle = String(entry.subtitle || "").trim();
              const rawPv = Number(entry.pointValue);
              const pointValue =
                Number.isFinite(rawPv) && rawPv >= 10 && rawPv <= 100
                  ? Math.round(rawPv)
                  : computeDeterministicPointValue(title, subtitle);
              return {
                id: generateId("item"),
                title,
                subtitle,
                contextTag: String(entry.contextTag || categoryPrompt || "Featured").trim(),
                subCategory:
                  mode === "movie_crew"
                    ? ((entry.subCategory as PoolItem["subCategory"]) ||
                      MOVIE_SUB_CATEGORIES[Math.floor(idx / perRole) % MOVIE_SUB_CATEGORIES.length].key)
                    : undefined,
                pointValue,
                status: "pending",
              };
            });
            return Response.json({ items, source: "gemini" });
          } else {
            geminiError = `Gemini returned ${rawItems.length} items instead of ${exactCount}`;
          }
        } catch (err) {
          geminiError = err instanceof Error ? err.message : "Failed to parse Gemini response";
        }
      }

      return Response.json({ items: [], error: geminiError || "Gemini API call failed" }, { status: 502 });
    }

    const fallbackItems = buildSmartFallback(mode, categoryPrompt, exactCount, playerCount);
    return Response.json({ items: fallbackItems, source: "built-in" });
  } catch {
    return Response.json({ items: [], error: "Invalid request" }, { status: 400 });
  }
}