import { tryEvaluateArithmetic } from '@bellframe/core';
import { useState, type KeyboardEvent } from 'react';

const KEYS = [
  '(',
  ')',
  '%',
  '⌫',
  '7',
  '8',
  '9',
  '÷',
  '4',
  '5',
  '6',
  '×',
  '1',
  '2',
  '3',
  '−',
  '0',
  '.',
  'C',
  '+',
] as const;

function normalizeExpression(value: string): string {
  return value.replaceAll('÷', '/').replaceAll('×', '*').replaceAll('−', '-');
}

export function Calculator() {
  const [expression, setExpression] = useState('');
  const [result, setResult] = useState<string>('0');
  const [error, setError] = useState<string | null>(null);

  const calculate = () => {
    const evaluated = tryEvaluateArithmetic(normalizeExpression(expression));
    if (evaluated.ok) {
      setResult(
        Number.isInteger(evaluated.value)
          ? String(evaluated.value)
          : String(Number(evaluated.value.toPrecision(12))),
      );
      setError(null);
    } else {
      setError(evaluated.error.message);
    }
  };

  const handleKey = (key: (typeof KEYS)[number]) => {
    if (key === 'C') {
      setExpression('');
      setResult('0');
      setError(null);
      return;
    }
    if (key === '⌫') {
      setExpression((current) => current.slice(0, -1));
      setError(null);
      return;
    }
    setExpression((current) => `${current}${key}`);
    setError(null);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === '=') {
      event.preventDefault();
      calculate();
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      setExpression('');
      setError(null);
    }
  };

  return (
    <section className="tool-panel calculator-panel" aria-labelledby="calculator-heading">
      <div className="calculator-layout">
        <h2 id="calculator-heading">Calculator</h2>
        <label className="sr-only" htmlFor="calculator-expression">
          Expression
        </label>
        <input
          id="calculator-expression"
          className="calculator-input"
          inputMode="decimal"
          autoComplete="off"
          value={expression}
          placeholder="Type an expression"
          onChange={(event) => {
            setExpression(event.target.value);
            setError(null);
          }}
          onKeyDown={handleKeyDown}
        />
        <output className="calculator-output" aria-live="polite">
          {error ? '—' : result}
        </output>
        {error ? (
          <p className="field-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="calculator-grid" aria-label="Calculator keypad">
          {KEYS.map((key) => (
            <button
              key={key}
              type="button"
              className={
                /[÷×−+]/.test(key) ? 'calculator-key calculator-key--operator' : 'calculator-key'
              }
              onClick={() => handleKey(key)}
              aria-label={key === '⌫' ? 'Delete last character' : key === 'C' ? 'Clear' : undefined}
            >
              {key}
            </button>
          ))}
          <button
            className="calculator-key calculator-key--equals"
            type="button"
            onClick={calculate}
          >
            =
          </button>
        </div>
      </div>
    </section>
  );
}
