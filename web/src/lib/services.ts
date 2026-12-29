/**
 * La API no guarda ni logo ni web del servicio, así que el icono se deduce del nombre.
 * Cada archivo de `public/services/` es el favicon del servicio, servido desde aquí para no
 * contarle a un tercero qué suscripciones tiene cada persona.
 *
 * Para añadir uno: `public/services/<archivo>.png` (96×96) y su línea en esta tabla.
 * Gana la primera coincidencia, así que lo específico va antes que lo general.
 */
const SERVICES: [file: string, ...keywords: string[]][] = [
  ["prime-video", "prime video"],
  ["audible", "audible"],
  ["amazon", "amazon"],
  ["icloud", "icloud"],
  ["apple", "apple"],
  ["youtube", "youtube"],
  ["netflix", "netflix"],
  ["spotify", "spotify"],
  ["disney", "disney"],
  ["hbo", "hbo"],
  ["filmin", "filmin"],
  ["dazn", "dazn"],
  ["crunchyroll", "crunchyroll"],
  ["github", "github"],
  ["figma", "figma"],
  ["notion", "notion"],
  ["vercel", "vercel"],
  ["adobe", "adobe"],
  ["canva", "canva"],
  ["chatgpt", "chatgpt", "openai"],
  ["claude", "claude"],
  ["1password", "1password"],
  ["linkedin", "linkedin"],
  ["xbox", "xbox", "game pass"],
  ["microsoft", "microsoft", "office 365"],
  ["playstation", "playstation", "ps plus"],
  ["nintendo", "nintendo"],
  ["duolingo", "duolingo"],
  ["strava", "strava"],
];

/** Minúsculas, sin tildes y con un solo espacio entre palabras: "iCloud+ 200 GB" → "icloud 200 gb". */
function normalize(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Ruta del icono, o null si no se reconoce el servicio. Solo cuentan palabras completas. */
export function serviceLogo(name: string): string | null {
  const words = ` ${normalize(name)} `;
  const match = SERVICES.find(([, ...keywords]) => keywords.some((k) => words.includes(` ${k} `)));
  return match ? `/services/${match[0]}.png` : null;
}

export function serviceInitial(name: string): string {
  return ([...normalize(name)][0] ?? "?").toUpperCase();
}
