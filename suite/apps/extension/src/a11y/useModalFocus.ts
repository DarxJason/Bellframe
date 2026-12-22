import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE =
  'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

type ModalFocusOptions = {
  active: boolean;
  onEscape: () => void;
  /** Element to focus when the modal opens; defaults to the first focusable control. */
  initialFocus?: () => HTMLElement | null | undefined;
  /** Element to focus when the modal closes; defaults to whatever was focused before. */
  restoreFocus?: () => HTMLElement | null | undefined;
};

/** Marks everything outside `container` inert so only the modal is reachable. */
function inertOutside(container: HTMLElement): () => void {
  const changed: HTMLElement[] = [];
  for (let node: HTMLElement = container; node.parentElement; node = node.parentElement) {
    for (const sibling of Array.from(node.parentElement.children)) {
      if (sibling === node || !(sibling instanceof HTMLElement) || sibling.inert) continue;
      sibling.inert = true;
      changed.push(sibling);
    }
  }
  return () => {
    for (const element of changed) element.inert = false;
  };
}

/** Traps Tab, closes on Escape, hides the page behind, and restores focus on close. */
export function useModalFocus(
  container: RefObject<HTMLElement | null>,
  { active, onEscape, initialFocus, restoreFocus }: ModalFocusOptions,
): void {
  const callbacks = useRef({ onEscape, initialFocus, restoreFocus });
  useEffect(() => {
    callbacks.current = { onEscape, initialFocus, restoreFocus };
  });

  useEffect(() => {
    const root = container.current;
    if (!active || !root) return undefined;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    const releaseInert = inertOutside(root);
    const focusables = () =>
      Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (element) => element.checkVisibility?.() !== false || element === document.activeElement,
      );
    (callbacks.current.initialFocus?.() ?? focusables()[0])?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        callbacks.current.onEscape();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = focusables();
      const first = items[0];
      const last = items.at(-1);
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      releaseInert();
      (callbacks.current.restoreFocus?.() ?? previouslyFocused)?.focus();
    };
  }, [active, container]);
}
