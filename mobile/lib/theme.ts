export const C = {
  green: "#107C65", greenDark: "#0B5F4D", greenSoft: "#E3F1EA", bg: "#FBF8F2", card: "#FFFFFF",
  text: "#26332B", muted: "#5B6B5F", border: "#D9DFCB", amberBg: "#FCEBCB", amberText: "#8A5A00", red: "#B3261E", gold: "#E0662F",
};
export const money = (cents: number | null | undefined) => `$${((cents ?? 0) / 100).toFixed(2)}`;
export function ago(iso: string) {
  const m = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hr ago`;
  return `${Math.round(h / 24)} d ago`;
}

export const SERIF = "DMSerifDisplay_400Regular";
