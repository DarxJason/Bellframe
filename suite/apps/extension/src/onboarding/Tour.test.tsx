import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Tour } from './Tour';
import type { TourStep } from './tour-steps';

const STEPS: TourStep[] = [
  { id: 'intro', title: 'Intro', body: 'Optional intro' },
  {
    id: 'menu',
    title: 'Menu',
    body: 'Required menu',
    target: '#menu',
    tab: 'schedule',
    required: true,
  },
  { id: 'panel', title: 'Panel', body: 'Optional panel', target: '#panel', settings: true },
  { id: 'ghost', title: 'Ghost', body: 'Missing target', target: '#missing' },
];

function renderTour(props: { steps?: TourStep[]; initialIndex?: number } = {}) {
  const root = document.createElement('div');
  root.id = 'root';
  root.innerHTML =
    '<header class="bellframe-header"><button id="gear">Gear</button></header>' +
    '<button id="menu">Menu</button><section id="panel">Panel</section>';
  document.body.append(root);
  const onStep = vi.fn();
  const onFinish = vi.fn();
  const onName = vi.fn();
  render(
    <Tour
      steps={props.steps ?? STEPS}
      {...(props.initialIndex === undefined ? {} : { initialIndex: props.initialIndex })}
      onStep={onStep}
      onName={onName}
      onFinish={onFinish}
      label="Test tour"
    />,
  );
  const gear = root.querySelector<HTMLButtonElement>('#gear')!;
  return { root, gear, onStep, onFinish, onName };
}

describe('Tour', () => {
  afterEach(() => {
    cleanup();
    document.getElementById('root')?.remove();
    vi.useRealTimers();
  });

  it('locks only the top menu and reports each step so the app can switch views', () => {
    const { root, gear, onStep } = renderTour();
    expect(gear.inert).toBe(true);
    expect(root.inert).toBeFalsy();
    expect(root.querySelector<HTMLButtonElement>('#menu')!.inert).toBeFalsy();
    expect(screen.getByRole('dialog', { name: 'Test tour' })).toHaveTextContent('Optional intro');
    expect(onStep).toHaveBeenLastCalledWith(STEPS[0], 0);

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(onStep).toHaveBeenLastCalledWith(STEPS[1], 1);
  });

  it('offers no skip on required steps and skips optional runs to the next required step', () => {
    const { onStep } = renderTour();
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Required menu');
    expect(screen.queryByRole('button', { name: 'Skip' })).toBeNull();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.getByRole('dialog')).toHaveTextContent('Required menu');
    expect(onStep).toHaveBeenLastCalledWith(STEPS[1], 1);
  });

  it('finishes when skipping the last optional run and restores the app', () => {
    const { gear, onFinish } = renderTour();
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(gear.inert).toBe(false);
  });

  it('passes over a step whose target never appears', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'performance'] });
    const { onFinish } = renderTour();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Missing target');
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('resumes at the saved step', () => {
    const { onStep } = renderTour({ initialIndex: 2 });
    expect(screen.getByRole('dialog')).toHaveTextContent('3 of 4');
    expect(onStep).toHaveBeenLastCalledWith(STEPS[2], 2);
  });

  it('asks for a name and falls back to Student when skipped', () => {
    const steps: TourStep[] = [
      { id: 'name', title: 'Welcome', body: 'What should we call you?', kind: 'name' },
      { id: 'next', title: 'Next step', body: 'After the name' },
    ];
    const first = renderTour({ steps });
    const continueButton = screen.getByRole('button', { name: 'Continue' });
    expect(continueButton).toBeDisabled();
    fireEvent.change(screen.getByRole('textbox', { name: 'Your name' }), {
      target: { value: '  Lexi  ' },
    });
    fireEvent.click(continueButton);
    expect(first.onName).toHaveBeenCalledWith('Lexi');
    expect(screen.getByRole('dialog')).toHaveTextContent('After the name');

    cleanup();
    document.getElementById('root')?.remove();
    const second = renderTour({ steps });
    fireEvent.click(screen.getByRole('button', { name: 'Skip for now' }));
    expect(second.onName).toHaveBeenCalledWith('Student');
    expect(screen.getByRole('dialog')).toHaveTextContent('After the name');
  });

  it('puts the chosen name in the title', () => {
    const steps: TourStep[] = [{ id: 'done', title: 'You’re all set, {name}!', body: 'Bye' }];
    document.body.append(Object.assign(document.createElement('div'), { id: 'root' }));
    render(
      <Tour steps={steps} name="Lexi" onStep={vi.fn()} onFinish={vi.fn()} label="Test tour" />,
    );
    expect(screen.getByRole('heading')).toHaveTextContent('You’re all set, Lexi!');
  });

  it('blocks clicks everywhere except the highlighted element', () => {
    renderTour();
    expect(document.querySelectorAll('.tour__block')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    // Four panels frame the target, leaving it usable.
    expect(document.querySelectorAll('.tour__block')).toHaveLength(4);
  });
});
