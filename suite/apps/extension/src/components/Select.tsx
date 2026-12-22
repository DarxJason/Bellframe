/* Options are driven from the combobox button (aria-activedescendant), which owns the keyboard
   handling; the option click handlers only serve the mouse and touch. */
/* eslint-disable jsx-a11y/click-events-have-key-events */
import { Check, ChevronDown } from 'lucide-react';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps {
  value: string;
  options: readonly SelectOption[];
  onChange: (value: string) => void;
  'aria-label': string;
  className?: string;
  disabled?: boolean;
}

type Placement = { top: number; left: number; width: number; maxHeight: number; above: boolean };

const GAP = 6;
const MAX_LIST_HEIGHT = 300;

/**
 * Themed replacement for the native select. The browser draws a native menu
 * itself, so it ignores the theme; this renders the list in the theme instead.
 */
export function Select({
  value,
  options,
  onChange,
  className = '',
  disabled = false,
  'aria-label': ariaLabel,
}: SelectProps) {
  const listId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typeahead = useRef({ text: '', timer: 0 });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [placement, setPlacement] = useState<Placement | null>(null);
  const [portalRoot, setPortalRoot] = useState<HTMLElement | null>(null);

  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  const selected = options[selectedIndex];

  const close = useCallback((refocus: boolean) => {
    setOpen(false);
    if (refocus) trigger.current?.focus();
  }, []);

  const openList = () => {
    if (disabled) return;
    setActive(selectedIndex);
    setPortalRoot(
      trigger.current?.closest<HTMLElement>('[role="dialog"], .bellframe-root') ?? document.body,
    );
    setOpen(true);
  };

  const choose = (index: number) => {
    const option = options[index];
    if (option && option.value !== value) onChange(option.value);
    close(true);
  };

  useLayoutEffect(() => {
    if (!open || !trigger.current) return;
    const rect = trigger.current.getBoundingClientRect();
    const room = (document.documentElement.clientHeight || window.innerHeight) - rect.bottom;
    const needed = Math.min(MAX_LIST_HEIGHT, options.length * 40 + 12);
    const above = room < needed + GAP && rect.top > room;
    const available = (above ? rect.top : room) - GAP - 8;
    setPlacement({
      top: above ? rect.top - GAP : rect.bottom + GAP,
      left: rect.left,
      width: rect.width,
      maxHeight: Math.max(120, Math.min(MAX_LIST_HEIGHT, available)),
      above,
    });
  }, [open, options.length]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (list.current?.contains(target) || trigger.current?.contains(target)) return;
      close(false);
    };
    const onViewportChange = (event: Event) => {
      if (list.current && event.target instanceof Node && list.current.contains(event.target))
        return;
      close(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [open, close]);

  useEffect(() => {
    if (!open) return;
    list.current?.children[active]?.scrollIntoView?.({ block: 'nearest' });
  }, [active, open, placement]);

  useEffect(() => () => window.clearTimeout(typeahead.current.timer), []);

  const move = (next: number) => setActive(Math.min(options.length - 1, Math.max(0, next)));

  const onKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
        event.preventDefault();
        openList();
      }
      return;
    }
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        move(active + 1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        move(active - 1);
        break;
      case 'Home':
        event.preventDefault();
        move(0);
        break;
      case 'End':
        event.preventDefault();
        move(options.length - 1);
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        choose(active);
        break;
      case 'Escape':
        event.preventDefault();
        event.stopPropagation();
        close(true);
        break;
      case 'Tab':
        close(false);
        break;
      default:
        if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
          window.clearTimeout(typeahead.current.timer);
          typeahead.current.text += event.key.toLowerCase();
          typeahead.current.timer = window.setTimeout(() => {
            typeahead.current.text = '';
          }, 600);
          const match = options.findIndex((option) =>
            option.label.toLowerCase().startsWith(typeahead.current.text),
          );
          if (match >= 0) move(match);
        }
    }
  };

  return (
    <span className={`themed-select ${className}`.trim()}>
      <button
        ref={trigger}
        type="button"
        role="combobox"
        className="themed-select__trigger"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        disabled={disabled}
        data-value={value}
        onClick={() => (open ? close(false) : openList())}
        onKeyDown={onKeyDown}
      >
        <span className="themed-select__value">{selected?.label ?? ''}</span>
        <ChevronDown className="themed-select__chevron" aria-hidden="true" />
      </button>
      {open && portalRoot
        ? createPortal(
            <ul
              ref={list}
              id={listId}
              role="listbox"
              tabIndex={-1}
              aria-label={ariaLabel}
              className="themed-select__list"
              data-placement={placement?.above ? 'above' : 'below'}
              style={{
                top: placement?.top ?? 0,
                left: placement?.left ?? 0,
                width: placement?.width,
                maxHeight: placement?.maxHeight,
                visibility: placement ? 'visible' : 'hidden',
              }}
            >
              {options.map((option, index) => (
                <li
                  key={option.value}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={option.value === value}
                  data-active={index === active || undefined}
                  className="themed-select__option"
                  onPointerMove={() => setActive(index)}
                  onClick={() => choose(index)}
                >
                  <span>{option.label}</span>
                  {option.value === value ? <Check aria-hidden="true" /> : null}
                </li>
              ))}
            </ul>,
            portalRoot,
          )
        : null}
    </span>
  );
}
