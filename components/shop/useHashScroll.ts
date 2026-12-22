import { useEffect, useRef } from "react";

const SCROLL_KEYS = ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", "Tab", " "];

/**
 * Sections below the shop move down when the apples arrive. Goes back to the one
 * in the address, once, unless the visitor has already moved.
 */
export function useHashScroll(loaded: boolean) {
  const moved = useRef(false);
  const done = useRef(false);

  useEffect(() => {
    const onMove = () => (moved.current = true);
    const onKey = (event: KeyboardEvent) => {
      if (SCROLL_KEYS.includes(event.key)) onMove();
    };
    window.addEventListener("wheel", onMove, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("wheel", onMove);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  useEffect(() => {
    if (!loaded || done.current) return;
    done.current = true;
    const id = window.location.hash.slice(1);
    if (id && !moved.current) document.getElementById(id)?.scrollIntoView({ behavior: "instant" });
  }, [loaded]);
}
