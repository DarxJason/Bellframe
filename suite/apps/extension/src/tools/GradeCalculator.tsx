import { calculateNeededScore, calculateResultingGrade } from '@bellframe/core';
import { useState, type FormEvent } from 'react';

type Mode = 'resulting' | 'needed';

type Values = {
  currentGrade: string;
  currentWeight: string;
  assignmentWeight: string;
  assignmentScore: string;
  targetGrade: string;
};

const INITIAL_VALUES: Values = {
  currentGrade: '90',
  currentWeight: '80',
  assignmentWeight: '20',
  assignmentScore: '90',
  targetGrade: '90',
};

function valueAsNumber(value: string): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new Error('Enter a number in every field.');
  return parsed;
}

function PercentField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="field-row">
      <span>{label}</span>
      <span className="percent-input">
        <input
          type="number"
          min="0"
          max="100"
          step="0.01"
          required
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <span aria-hidden="true">%</span>
      </span>
    </label>
  );
}

export function GradeCalculator() {
  const [mode, setMode] = useState<Mode>('resulting');
  const [values, setValues] = useState<Values>(INITIAL_VALUES);
  const [result, setResult] = useState<string | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resultVersion, setResultVersion] = useState(0);

  const update = (key: keyof Values, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
    setResult(null);
    setError(null);
  };

  const selectMode = (next: Mode) => {
    setMode(next);
    setResult(null);
    setDetail(null);
    setError(null);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    try {
      if (mode === 'resulting') {
        const answer = calculateResultingGrade({
          currentGrade: valueAsNumber(values.currentGrade),
          currentWeight: valueAsNumber(values.currentWeight),
          assignmentWeight: valueAsNumber(values.assignmentWeight),
          assignmentScore: valueAsNumber(values.assignmentScore),
        });
        setResult(`${answer.resultingGrade.toFixed(2)}%`);
        const sign = answer.change >= 0 ? '+' : '';
        setDetail(`${sign}${answer.change.toFixed(2)} points from the current grade`);
      } else {
        const answer = calculateNeededScore({
          currentGrade: valueAsNumber(values.currentGrade),
          completedWeight: valueAsNumber(values.currentWeight),
          futureWeight: valueAsNumber(values.assignmentWeight),
          targetGrade: valueAsNumber(values.targetGrade),
        });
        setResult(`${Math.max(0, answer.neededScore).toFixed(2)}%`);
        setDetail(
          answer.status === 'impossible'
            ? 'This target is not possible with a score capped at 100%.'
            : answer.status === 'already-guaranteed'
              ? 'The target is already guaranteed under these assumptions.'
              : 'Score needed on the future assignment.',
        );
      }
      setResultVersion((version) => version + 1);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Check the entered percentages.');
      setResult(null);
      setDetail(null);
    }
  };

  return (
    <section className="tool-panel" aria-labelledby="grade-heading">
      <h2 id="grade-heading">Grade calculator</h2>
      <div className="mode-switch" role="group" aria-label="Grade calculation mode">
        <button
          type="button"
          aria-pressed={mode === 'resulting'}
          onClick={() => selectMode('resulting')}
        >
          Resulting grade
        </button>
        <button type="button" aria-pressed={mode === 'needed'} onClick={() => selectMode('needed')}>
          Needed score
        </button>
      </div>
      <form onSubmit={submit}>
        <PercentField
          label="Current grade"
          value={values.currentGrade}
          onChange={(value) => update('currentGrade', value)}
        />
        <PercentField
          label={mode === 'resulting' ? 'Current grade weight' : 'Completed course weight'}
          value={values.currentWeight}
          onChange={(value) => update('currentWeight', value)}
        />
        <PercentField
          label={mode === 'resulting' ? 'Assignment weight' : 'Future assignment weight'}
          value={values.assignmentWeight}
          onChange={(value) => update('assignmentWeight', value)}
        />
        {mode === 'resulting' ? (
          <PercentField
            label="Assignment score"
            value={values.assignmentScore}
            onChange={(value) => update('assignmentScore', value)}
          />
        ) : (
          <PercentField
            label="Target final grade"
            value={values.targetGrade}
            onChange={(value) => update('targetGrade', value)}
          />
        )}
        <p className="form-note">
          Weights are percentages and are normalized across the entered work.
        </p>
        <button className="primary-button primary-button--compact" type="submit">
          Calculate
        </button>
      </form>
      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : null}
      {result ? (
        <output className="grade-result" key={resultVersion} aria-live="polite">
          <strong>{result}</strong>
          <span>{detail}</span>
        </output>
      ) : null}
    </section>
  );
}
