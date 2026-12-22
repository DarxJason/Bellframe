import { UserRound } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';

import { isNameAllowed, NAME_REJECTED_MESSAGE } from './name-filter';
import { cleanDisplayName, FALLBACK_NAME } from './onboarding-state';
import { skipTarget, type TourStep } from './tour-steps';

/** Steps whose target never renders (for example a section hidden by the current theme) are passed over. */
const MISSING_TARGET_MS = 1500;
const SPOTLIGHT_PADDING = 6;
/** Matches the spotlight transition in CSS; outside a step change it tracks the target instantly. */
const GLIDE_MS = 320;
const CARD_HEIGHT_ESTIMATE = 210;
const CARD_GAP = 14;
const MAX_DOTS = 10;
/** The top menu stays locked so a tour cannot be cut short by switching views or surfaces. */
const LOCKED_CONTROLS = '.bellframe-header button';

type Rect = { top: number; left: number; width: number; height: number };
type Measured = { stepId: string; rect: Rect; radius: number };

export interface TourProps {
  steps: readonly TourStep[];
  /** Step to start on, so a tour closed part-way resumes where it was left. */
  initialIndex?: number;
  /** Called whenever a step becomes active so the app can show its tab or drawer and save progress. */
  onStep: (step: TourStep, index: number) => void;
  /** Called with the name from a name step; skipping it reports the fallback name. */
  onName?: (name: string) => void;
  onFinish: () => void;
  label: string;
  /** Fills `{name}` in step titles. */
  name?: string;
  reducedMotion?: boolean;
}

/**
 * The visible part of the target's box (cut to its scrolling containers, so it
 * never spills over a sticky header), grown to cover any popup it has open such
 * as a theme dropdown's option list, which renders elsewhere in the page.
 */
function measureTarget(element: HTMLElement): Rect {
  let { top, left, right, bottom } = element.getBoundingClientRect();
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(parent);
    if (overflowX === 'visible' && overflowY === 'visible') continue;
    const clip = parent.getBoundingClientRect();
    top = Math.max(top, clip.top);
    left = Math.max(left, clip.left);
    right = Math.max(left, Math.min(right, clip.right));
    bottom = Math.max(top, Math.min(bottom, clip.bottom));
  }
  for (const control of element.querySelectorAll('[aria-expanded="true"][aria-controls]')) {
    const popup = document.getElementById(control.getAttribute('aria-controls') ?? '');
    const box = popup?.getBoundingClientRect();
    if (!box?.width || !box.height) continue;
    top = Math.min(top, box.top);
    left = Math.min(left, box.left);
    right = Math.max(right, box.right);
    bottom = Math.max(bottom, box.bottom);
  }
  return {
    top: Math.round(top),
    left: Math.round(left),
    width: Math.round(right - left),
    height: Math.round(bottom - top),
  };
}

function sameRect(a: Rect | null, b: Rect | null): boolean {
  return (
    a === b ||
    (a !== null &&
      b !== null &&
      a.top === b.top &&
      a.left === b.left &&
      a.width === b.width &&
      a.height === b.height)
  );
}

/**
 * A guided walkthrough. Only the highlighted element can be used: the dimmed
 * area around it blocks clicks, and the top menu buttons are made inert until
 * the tour ends. The spotlight stays on the previous target until the next one
 * is measured, glides across, then tracks scrolling and resizing instantly.
 */
export function Tour({
  steps,
  initialIndex = 0,
  onStep,
  onName,
  onFinish,
  label,
  name: displayName,
  reducedMotion = false,
}: TourProps) {
  const [index, setIndex] = useState(() => Math.min(Math.max(0, initialIndex), steps.length));
  const [direction, setDirection] = useState<1 | -1>(1);
  const [measured, setMeasured] = useState<Measured | null>(null);
  const [gliding, setGliding] = useState(false);
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const primaryButton = useRef<HTMLButtonElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const callbacks = useRef({ onStep, onFinish, onName });
  useEffect(() => {
    callbacks.current = { onStep, onFinish, onName };
  });

  const step = steps[index];
  const finished = index >= steps.length;
  const targetReady = Boolean(step?.target && measured?.stepId === step.id);
  // Keep the last spotlight in place while the next target is found so it can move, not jump.
  const spot = step?.target ? (measured?.rect ?? null) : null;

  const goTo = (next: number) => {
    setDirection(next < index ? -1 : 1);
    setIndex(Math.max(0, next));
  };

  const submitName = (value: string) => {
    const clean = cleanDisplayName(value);
    if (clean && !isNameAllowed(clean)) {
      setNameError(NAME_REJECTED_MESSAGE);
      return;
    }
    callbacks.current.onName?.(clean || FALLBACK_NAME);
    goTo(index + 1);
  };

  useEffect(() => {
    if (finished) {
      callbacks.current.onFinish();
      return;
    }
    if (step) callbacks.current.onStep(step, index);
  }, [finished, step, index]);

  useEffect(() => {
    if (finished) return undefined;
    const locked = [...document.querySelectorAll<HTMLElement>(LOCKED_CONTROLS)];
    for (const control of locked) control.inert = true;
    return () => {
      for (const control of locked) control.inert = false;
    };
  }, [finished]);

  // Follow the target every frame: tabs, lazy panels, and the drawer settle after the step changes.
  useLayoutEffect(() => {
    if (!step?.target) return undefined;
    const { id: stepId, target: selector } = step;
    const startedAt = performance.now();
    // A target that was found and then disappeared was navigated away from by the student;
    // only targets that never render are skipped.
    let seen = false;
    let scrolled = false;
    let frame = 0;
    let previous: Rect | null = null;
    let glideTimer = 0;
    const measure = () => {
      const element = document.querySelector<HTMLElement>(selector);
      if (!element) {
        if (!seen && performance.now() - startedAt > MISSING_TARGET_MS) {
          setIndex((current) => Math.max(0, current + direction));
          return;
        }
      } else {
        seen = true;
        if (!scrolled) {
          element.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
          scrolled = true;
        }
        const next = measureTarget(element);
        if (!sameRect(previous, next)) {
          if (!previous) {
            // Animate only the move to a new target; later changes (scrolling, a dropdown
            // opening) follow the element exactly so the outline never trails behind it.
            setGliding(true);
            window.clearTimeout(glideTimer);
            glideTimer = window.setTimeout(() => setGliding(false), GLIDE_MS);
          }
          previous = next;
          const radius = Number.parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0;
          setMeasured({ stepId, rect: next, radius });
        }
      }
      frame = requestAnimationFrame(measure);
    };
    measure();
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(glideTimer);
    };
  }, [step, direction]);

  useEffect(() => {
    if (step?.kind === 'name') nameInput.current?.focus();
    else primaryButton.current?.focus();
  }, [step, targetReady]);

  // Escape skips optional steps only; required steps ignore it.
  useEffect(() => {
    if (!step || step.required) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      // A dropdown inside the highlighted element closes on Escape without skipping the step.
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      if (step.kind === 'name') {
        callbacks.current.onName?.(FALLBACK_NAME);
        setDirection(1);
        setIndex(index + 1);
        return;
      }
      setDirection(1);
      setIndex(skipTarget(steps, index));
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [index, step, steps]);

  if (finished || !step) return null;

  const last = index === steps.length - 1;
  const rect = targetReady ? (measured?.rect ?? null) : null;
  const waiting = Boolean(step.target) && !targetReady;

  const viewportHeight = globalThis.innerHeight || 600;
  const viewportWidth = globalThis.innerWidth || 360;
  const cardWidth = Math.min(300, viewportWidth - 24);
  let cardStyle: CSSProperties | undefined;
  let placement: 'below' | 'above' | 'side' | 'center' = 'center';
  if (rect) {
    const centeredLeft = Math.min(
      Math.max(12, rect.left + rect.width / 2 - cardWidth / 2),
      viewportWidth - cardWidth - 12,
    );
    // The pointer sits under the middle of the target, kept clear of the rounded corners.
    const caret = Math.min(Math.max(22, rect.left + rect.width / 2 - centeredLeft), cardWidth - 22);
    const below = viewportHeight - (rect.top + rect.height);
    const right = viewportWidth - (rect.left + rect.width);
    // Prefer below or above; tall targets such as the widget rail get the card beside them.
    if (below >= CARD_HEIGHT_ESTIMATE && below >= rect.top) {
      placement = 'below';
      cardStyle = {
        left: centeredLeft,
        width: cardWidth,
        top: rect.top + rect.height + SPOTLIGHT_PADDING + CARD_GAP,
        '--tour-caret': `${caret}px`,
      } as CSSProperties;
    } else if (rect.top >= CARD_HEIGHT_ESTIMATE) {
      placement = 'above';
      cardStyle = {
        left: centeredLeft,
        width: cardWidth,
        bottom: viewportHeight - rect.top + SPOTLIGHT_PADDING + CARD_GAP,
        '--tour-caret': `${caret}px`,
      } as CSSProperties;
    } else {
      placement = 'side';
      const top = Math.min(Math.max(12, rect.top), viewportHeight - CARD_HEIGHT_ESTIMATE);
      cardStyle =
        right >= cardWidth + 28
          ? { left: rect.left + rect.width + CARD_GAP, width: cardWidth, top }
          : rect.left >= cardWidth + 28
            ? { left: rect.left - cardWidth - CARD_GAP, width: cardWidth, top }
            : { left: centeredLeft, width: cardWidth, bottom: 12 };
    }
  }

  const dotCount = Math.min(steps.length, MAX_DOTS);
  const activeDot = Math.min(dotCount - 1, Math.floor((index * dotCount) / steps.length));
  // Follow the target's own corner shape, so round buttons get a round outline.
  const radius =
    spot && measured
      ? Math.min(measured.radius + SPOTLIGHT_PADDING, (spot.height + SPOTLIGHT_PADDING * 2) / 2)
      : 0;
  // Only the highlighted element takes clicks. Until the step's target is found, nothing does.
  const hole = rect
    ? {
        top: rect.top - SPOTLIGHT_PADDING,
        left: rect.left - SPOTLIGHT_PADDING,
        right: rect.left + rect.width + SPOTLIGHT_PADDING,
        bottom: rect.top + rect.height + SPOTLIGHT_PADDING,
      }
    : null;

  return createPortal(
    <div className="tour" data-reduced-motion={reducedMotion ? 'true' : 'false'}>
      {hole ? (
        <>
          <div className="tour__block" style={{ top: 0, left: 0, right: 0, height: hole.top }} />
          <div className="tour__block" style={{ top: hole.bottom, left: 0, right: 0, bottom: 0 }} />
          <div
            className="tour__block"
            style={{ top: hole.top, height: hole.bottom - hole.top, left: 0, width: hole.left }}
          />
          <div
            className="tour__block"
            style={{ top: hole.top, height: hole.bottom - hole.top, left: hole.right, right: 0 }}
          />
        </>
      ) : (
        <div className="tour__block" style={{ inset: 0 }} />
      )}
      <div className={`tour__dim ${spot ? 'tour__dim--hidden' : ''}`.trim()} aria-hidden="true" />
      {spot ? (
        <div
          className={`tour__spotlight ${gliding ? 'tour__spotlight--glide' : ''}`.trim()}
          aria-hidden="true"
          style={{
            top: spot.top - SPOTLIGHT_PADDING,
            left: spot.left - SPOTLIGHT_PADDING,
            width: spot.width + SPOTLIGHT_PADDING * 2,
            height: spot.height + SPOTLIGHT_PADDING * 2,
            borderRadius: radius,
          }}
        />
      ) : null}
      <section
        className={`tour__card tour__card--${placement} ${waiting ? 'tour__card--waiting' : ''}`.trim()}
        style={cardStyle}
        role="dialog"
        aria-modal="false"
        aria-label={label}
        aria-describedby="tour-body"
        key={step.id}
      >
        <p className="tour__progress">
          {index + 1} of {steps.length}
        </p>
        <h2 className="tour__title">
          {step.emoji ? (
            <span className="tour__emoji" aria-hidden="true">
              {step.emoji}
            </span>
          ) : null}
          {step.title.replace(/,? \{name\}/, displayName ? `, ${displayName}` : '')}
        </h2>
        <p className="tour__body" id="tour-body">
          {step.body}
        </p>
        {step.kind === 'name' ? (
          <form
            className="tour__name"
            onSubmit={(event) => {
              event.preventDefault();
              if (cleanDisplayName(name)) submitName(name);
            }}
          >
            <label className="tour__field">
              <UserRound aria-hidden />
              <span className="tour__visually-hidden">Your name</span>
              <input
                ref={nameInput}
                type="text"
                value={name}
                maxLength={40}
                autoComplete="given-name"
                placeholder="Enter your name"
                onChange={(event) => {
                  setName(event.target.value);
                  setNameError(null);
                }}
              />
            </label>
            {nameError ? (
              <p className="field-error" role="alert">
                {nameError}
              </p>
            ) : null}
            <div className="tour__actions">
              <button
                className="tour__later"
                type="button"
                onClick={() => submitName(FALLBACK_NAME)}
              >
                Skip for now
              </button>
              <button className="tour__next" type="submit" disabled={!cleanDisplayName(name)}>
                Continue
              </button>
            </div>
          </form>
        ) : (
          <div className="tour__actions">
            {step.required ? (
              <span className="tour__dots" aria-hidden="true">
                {Array.from({ length: dotCount }, (_, dot) => (
                  <i key={dot} className={dot === activeDot ? 'is-active' : undefined} />
                ))}
              </span>
            ) : (
              <span className="tour__dots">
                <button
                  className="tour__skip"
                  type="button"
                  onClick={() => goTo(skipTarget(steps, index))}
                >
                  Skip
                </button>
              </span>
            )}
            {index > 0 ? (
              <button className="tour__back" type="button" onClick={() => goTo(index - 1)}>
                Back
              </button>
            ) : null}
            <button
              ref={primaryButton}
              className="tour__next"
              type="button"
              onClick={() => goTo(index + 1)}
            >
              {last ? 'Done' : 'Next'}
            </button>
          </div>
        )}
      </section>
    </div>,
    document.body,
  );
}
