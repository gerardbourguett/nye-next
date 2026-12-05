import { useRef, useState, type KeyboardEvent } from "react";

/**
 * One tab stop for a set of controls: arrows, Home and End move between them,
 * Enter and Space activate. Returns the props to spread on each control.
 */
export function useRoving<K extends string | number>(keys: readonly K[], preferred: K | null | undefined, wrap = false) {
  const [active, setActive] = useState<K | null>(null);
  const nodes = useRef(new Map<K, Element>());
  const fallback = preferred !== null && preferred !== undefined && keys.includes(preferred) ? preferred : keys[0];
  const stop = active !== null && keys.includes(active) ? active : fallback;

  return (key: K, activate: () => void) => ({
    ref: (node: Element | null) => {
      if (node) nodes.current.set(key, node);
      else nodes.current.delete(key);
    },
    tabIndex: key === stop ? 0 : -1,
    onFocus: () => setActive(key),
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        activate();
        return;
      }
      const index = keys.indexOf(key);
      let target: number;
      if (event.key === "ArrowRight" || event.key === "ArrowDown") target = index + 1;
      else if (event.key === "ArrowLeft" || event.key === "ArrowUp") target = index - 1;
      else if (event.key === "Home") target = 0;
      else if (event.key === "End") target = keys.length - 1;
      else return;
      event.preventDefault();
      target = wrap ? (target + keys.length) % keys.length : Math.min(keys.length - 1, Math.max(0, target));
      (nodes.current.get(keys[target]) as HTMLElement | SVGElement | undefined)?.focus();
    },
  });
}
