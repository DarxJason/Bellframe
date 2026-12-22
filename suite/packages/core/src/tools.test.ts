import { describe, expect, it } from 'vitest';

import { ArithmeticError, evaluateArithmetic, tryEvaluateArithmetic } from './calculator';
import { calculateNeededScore, calculateResultingGrade } from './grades';
import { convertUnit, getUnitsForCategory } from './units';

describe('safe arithmetic parser', () => {
  it('supports precedence, decimals, parentheses, unary signs, and percentages', () => {
    expect(evaluateArithmetic('2 + 3 * 4')).toBe(14);
    expect(evaluateArithmetic('(2 + 3) * 4')).toBe(20);
    expect(evaluateArithmetic('.5 + 1.25')).toBe(1.75);
    expect(evaluateArithmetic('2 * -3')).toBe(-6);
    expect(evaluateArithmetic('50% * 200')).toBe(100);
  });

  it('does not accept JavaScript or implicit execution syntax', () => {
    const result = tryEvaluateArithmetic('globalThis.alert(1)');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('invalid-token');
  });

  it('returns visible errors for invalid expressions', () => {
    expect(() => evaluateArithmetic('1 / 0')).toThrowError(ArithmeticError);
    expect(() => evaluateArithmetic('(1 + 2')).toThrow('Missing closing parenthesis');
    expect(() => evaluateArithmetic('')).toThrow('Enter an expression');
    expect(tryEvaluateArithmetic('2 +').ok).toBe(false);
  });
});

describe('grade calculators', () => {
  it('calculates the resulting weighted grade and change', () => {
    const result = calculateResultingGrade({
      currentGrade: 90,
      currentWeight: 80,
      assignmentWeight: 20,
      assignmentScore: 100,
    });
    expect(result.resultingGrade).toBe(92);
    expect(result.change).toBe(2);
  });

  it('calculates an achievable needed score', () => {
    const result = calculateNeededScore({
      currentGrade: 90,
      completedWeight: 80,
      futureWeight: 20,
      targetGrade: 92,
    });
    expect(result.neededScore).toBe(100);
    expect(result.status).toBe('achievable');
  });

  it('identifies impossible and already-guaranteed targets', () => {
    expect(
      calculateNeededScore({
        currentGrade: 70,
        completedWeight: 90,
        futureWeight: 10,
        targetGrade: 90,
      }).status,
    ).toBe('impossible');
    expect(
      calculateNeededScore({
        currentGrade: 100,
        completedWeight: 90,
        futureWeight: 10,
        targetGrade: 80,
      }).status,
    ).toBe('already-guaranteed');
  });

  it('rejects invalid percentages and zero future weight', () => {
    expect(() =>
      calculateResultingGrade({
        currentGrade: 101,
        currentWeight: 80,
        assignmentWeight: 20,
        assignmentScore: 100,
      }),
    ).toThrow();
    expect(() =>
      calculateNeededScore({
        currentGrade: 90,
        completedWeight: 100,
        futureWeight: 0,
        targetGrade: 90,
      }),
    ).toThrow();
  });
});

describe('unit converter', () => {
  it('converts common length, mass, time, area, and volume units', () => {
    expect(convertUnit(1, 'length', 'mile', 'kilometer')).toBeCloseTo(1.609344, 12);
    expect(convertUnit(1, 'mass', 'pound', 'gram')).toBeCloseTo(453.59237, 8);
    expect(convertUnit(2, 'time', 'hour', 'minute')).toBe(120);
    expect(convertUnit(1, 'area', 'acre', 'square-foot')).toBeCloseTo(43_560, 8);
    expect(convertUnit(1, 'volume', 'gallon', 'liter')).toBeCloseTo(3.785411784, 12);
  });

  it('converts temperatures without unnecessary rounding', () => {
    expect(convertUnit(32, 'temperature', 'fahrenheit', 'celsius')).toBeCloseTo(0, 12);
    expect(convertUnit(100, 'temperature', 'celsius', 'fahrenheit')).toBeCloseTo(212, 12);
    expect(convertUnit(0, 'temperature', 'celsius', 'kelvin')).toBeCloseTo(273.15, 12);
  });

  it('rejects unknown units, non-finite values, and temperatures below absolute zero', () => {
    expect(() => convertUnit(1, 'length', 'bogus', 'meter')).toThrow('Unknown length unit');
    expect(() => convertUnit(Number.NaN, 'length', 'meter', 'foot')).toThrow('must be finite');
    expect(() => convertUnit(-274, 'temperature', 'celsius', 'kelvin')).toThrow(
      'below absolute zero',
    );
  });

  it('exposes a focused unit list for selectors', () => {
    expect(getUnitsForCategory('volume').some((unit) => unit.id === 'liter')).toBe(true);
  });
});
