import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

/** Detect edits in shared desktop forms without retaining draft values or credentials. */
export function useOperatorDraftWarning() {
  const route = useLocation();
  const changed = useRef(new Set<Element>());
  useEffect(() => {
    changed.current.clear();
    const mark = (event: Event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement) || target.closest("[data-operator-control]")) return;
      if (!target.closest('main, [data-slot="dialog-content"], [data-slot="sheet-content"]')) return;
      if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement ||
        target instanceof HTMLTextAreaElement || target.isContentEditable)) return;
      if (target instanceof HTMLInputElement && ["search", "button", "submit", "hidden"].includes(target.type)) return;
      if (target.closest("form") || target.isContentEditable || target.closest('[role="dialog"]')) changed.current.add(target);
    };
    document.addEventListener("input", mark, true);
    document.addEventListener("change", mark, true);
    return () => {
      document.removeEventListener("input", mark, true);
      document.removeEventListener("change", mark, true);
    };
  }, [route.key]);
  return () => {
    for (const element of changed.current) if (element.isConnected) return true;
    return false;
  };
}
