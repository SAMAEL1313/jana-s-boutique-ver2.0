import { useEffect, type RefObject } from "react";

/** While `open`, calls `close` on a pointer press outside `ref` or on Escape (works for mouse, touch and keyboard). */
export function useDismiss(ref: RefObject<HTMLElement | null>, open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const el = ref.current;
      // The first button in each menu is its trigger: return focus there so it doesn't fall to <body>.
      if (el && el.contains(document.activeElement)) el.querySelector("button")?.focus();
      close();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [ref, open, close]);
}
