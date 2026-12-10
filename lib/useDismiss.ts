import { useEffect } from "react";

// Close a dropdown when the user clicks/taps anywhere outside it, or presses Escape.
// The dropdown's wrapper (button + menu) must carry the data-profile-menu attribute.
export function useDismiss(open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const down = (e: Event) => {
      const t = e.target as Element | null;
      if (!t || !t.closest("[data-profile-menu]")) close();
    };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("pointerdown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("keydown", key);
    };
  }, [open, close]);
}
