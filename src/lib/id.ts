export const AVATAR_POOL: readonly string[] = [
  "🦊",
  "🐼",
  "🦄",
  "🐸",
  "🦁",
  "🐯",
  "🐙",
  "🦋",
  "🐲",
  "🦅",
  "🐨",
];

export function generateId(prefix = "id"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
}

export function generateRoomCode(): string {
  const characters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const codeLength = 6;
  let code = "";
  for (let i = 0; i < codeLength; i++) {
    code += characters.charAt(Math.floor(Math.random() * characters.length));
  }
  return code;
}