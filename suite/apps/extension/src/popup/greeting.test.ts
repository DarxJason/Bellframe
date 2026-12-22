import { describe, expect, it } from 'vitest';

import { greetingFor, schoolHour } from './greeting';

describe('greetingFor', () => {
  it('greets by name for the time of day', () => {
    expect(greetingFor('Alex', 8)).toBe('Good morning, Alex');
    expect(greetingFor('Student', 13)).toBe('Good afternoon, Student');
    expect(greetingFor('Lexi', 19)).toBe('Good evening, Lexi');
  });

  it('reads the hour in the school timezone', () => {
    expect(schoolHour(new Date('2026-10-05T13:30:00Z'), 'America/New_York')).toBe(9);
  });
});
