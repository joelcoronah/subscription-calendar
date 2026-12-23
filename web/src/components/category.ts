const TINTS = [
  "bg-tint-sky",
  "bg-tint-mint",
  "bg-tint-butter",
  "bg-tint-lilac",
  "bg-tint-peach",
];

/** La categoría es texto libre: el mismo texto recibe siempre el mismo color. */
export function categoryTint(category: string | null): string {
  const key = category?.trim().toLowerCase();
  if (!key) return "bg-tint-fog";
  let hash = 0;
  for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return TINTS[hash % TINTS.length];
}
