import { describe, expect, it } from 'vitest';
import type { SchoolQuickLink } from './contracts';
import { getHouseStandings } from './house-points';

const link = (label: string, points: number, icon?: string): SchoolQuickLink => ({
  id: label,
  label,
  url: 'https://www.school.example/',
  ...(icon ? { icon } : {}),
  sortOrder: points,
  isEnabled: true,
});

describe('getHouseStandings', () => {
  it('always returns the six houses ranked by points', () => {
    const standings = getHouseStandings([
      link('Azure', 40),
      link('Indigo', 75),
      link('Ruby', 60),
      link('Unrelated legacy link', 999),
    ]);

    expect(standings).toHaveLength(6);
    expect(standings.slice(0, 3).map(({ name, points, rank }) => ({ name, points, rank }))).toEqual(
      [
        { name: 'Indigo', points: 75, rank: 1 },
        { name: 'Ruby', points: 60, rank: 2 },
        { name: 'Azure', points: 40, rank: 3 },
      ],
    );
  });

  it('uses the published house key and clamps negative scores', () => {
    const standings = getHouseStandings([link('Old label', -4, 'house:rose')]);
    expect(standings.find((house) => house.key === 'rose')?.points).toBe(0);
  });
});
