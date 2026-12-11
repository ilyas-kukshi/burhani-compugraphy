import { useLayoutEffect, useRef } from "react";

const WIDEST = 100;
const NARROWEST = 75; // Anek Latin's minimum width
const STEP = 5;

/**
 * Narrows a single line of text along the font's width axis until it fits its box,
 * the way the form generator fits names into the form's boxes. If it still doesn't fit
 * at the narrowest width, the CSS ellipsis takes over (the full name stays in the title).
 */
export function useFitWidth<T extends HTMLElement>(text: string) {
  const ref = useRef<T>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      let stretch = WIDEST;
      el.style.fontStretch = `${stretch}%`;
      while (el.scrollWidth > el.clientWidth && stretch > NARROWEST) {
        stretch -= STEP;
        el.style.fontStretch = `${stretch}%`;
      }
    };
    fit();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, [text]);

  return ref;
}
