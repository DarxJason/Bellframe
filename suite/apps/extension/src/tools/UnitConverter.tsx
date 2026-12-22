import { convertUnit, getUnitsForCategory, type UnitCategory } from '@bellframe/core';
import { ArrowDownUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Select } from '../components/Select';

const CATEGORIES: ReadonlyArray<{ id: UnitCategory; label: string }> = [
  { id: 'length', label: 'Length' },
  { id: 'mass', label: 'Mass' },
  { id: 'temperature', label: 'Temperature' },
  { id: 'time', label: 'Time' },
  { id: 'area', label: 'Area' },
  { id: 'volume', label: 'Volume' },
];

const DEFAULT_UNITS: Record<UnitCategory, readonly [string, string]> = {
  length: ['meter', 'foot'],
  mass: ['kilogram', 'pound'],
  temperature: ['fahrenheit', 'celsius'],
  time: ['minute', 'hour'],
  area: ['square-meter', 'square-foot'],
  volume: ['liter', 'gallon'],
};

function formatResult(value: number): string {
  if (value === 0) return '0';
  const absolute = Math.abs(value);
  if (absolute >= 1e10 || absolute < 1e-8) return value.toExponential(8);
  return String(Number(value.toPrecision(12)));
}

export function UnitConverter() {
  const [category, setCategory] = useState<UnitCategory>('length');
  const [fromUnit, setFromUnit] = useState('meter');
  const [toUnit, setToUnit] = useState('foot');
  const [input, setInput] = useState('1');

  const units = getUnitsForCategory(category);
  const conversion = useMemo(() => {
    try {
      const value = Number(input);
      if (!Number.isFinite(value)) return { result: null, error: 'Enter a valid number.' };
      return { result: formatResult(convertUnit(value, category, fromUnit, toUnit)), error: null };
    } catch (error) {
      return { result: null, error: error instanceof Error ? error.message : 'Conversion failed.' };
    }
  }, [category, fromUnit, input, toUnit]);

  const changeCategory = (next: UnitCategory) => {
    const [from, to] = DEFAULT_UNITS[next];
    setCategory(next);
    setFromUnit(from);
    setToUnit(to);
  };

  return (
    <section className="tool-panel" aria-labelledby="converter-heading">
      <h2 id="converter-heading">Unit converter</h2>
      <label className="stacked-field">
        <span>Category</span>
        <Select
          aria-label="Category"
          value={category}
          onChange={(value) => changeCategory(value as UnitCategory)}
          options={CATEGORIES.map((item) => ({ value: item.id, label: item.label }))}
        />
      </label>
      <div className="converter-grid">
        <label className="stacked-field">
          <span>From</span>
          <input
            type="number"
            step="any"
            value={input}
            onChange={(event) => setInput(event.target.value)}
          />
          <Select
            aria-label="From unit"
            value={fromUnit}
            onChange={setFromUnit}
            options={units.map((unit) => ({
              value: unit.id,
              label: `${unit.label} (${unit.symbol})`,
            }))}
          />
        </label>
        <button
          className="swap-button"
          type="button"
          aria-label="Swap conversion units"
          onClick={() => {
            setFromUnit(toUnit);
            setToUnit(fromUnit);
          }}
        >
          <ArrowDownUp aria-hidden="true" />
        </button>
        <label className="stacked-field">
          <span>To</span>
          <output className="converter-output">{conversion.result ?? '—'}</output>
          <Select
            aria-label="To unit"
            value={toUnit}
            onChange={setToUnit}
            options={units.map((unit) => ({
              value: unit.id,
              label: `${unit.label} (${unit.symbol})`,
            }))}
          />
        </label>
      </div>
      {conversion.error ? (
        <p className="field-error" role="alert">
          {conversion.error}
        </p>
      ) : null}
    </section>
  );
}
