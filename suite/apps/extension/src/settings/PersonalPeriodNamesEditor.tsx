import {
  MAX_PERSONAL_PERIOD_NAME_LENGTH,
  PERSONAL_PERIODS,
  PersonalPeriodNamesSchema,
  type PersonalPeriod,
  type PersonalPeriodNames,
} from '@bellframe/core';
import { useEffect, useRef, useState } from 'react';

export interface PersonalPeriodNamesEditorProps {
  names: PersonalPeriodNames;
  onSave: (names: PersonalPeriodNames) => void;
}

function namesMatch(left: PersonalPeriodNames, right: PersonalPeriodNames): boolean {
  return PERSONAL_PERIODS.every((period) => left[period] === right[period]);
}

export function PersonalPeriodNamesEditor({ names, onSave }: PersonalPeriodNamesEditorProps) {
  const [draftNames, setDraftNames] = useState<PersonalPeriodNames>(() => ({ ...names }));
  const editingPeriodRef = useRef<PersonalPeriod | null>(null);
  const submittedNamesRef = useRef<PersonalPeriodNames | null>(null);

  useEffect(() => {
    const editingPeriod = editingPeriodRef.current;
    const submittedNames = submittedNamesRef.current;
    const isSubmittedUpdate = submittedNames !== null && namesMatch(names, submittedNames);
    submittedNamesRef.current = null;

    setDraftNames((current) => ({
      ...names,
      ...(editingPeriod && isSubmittedUpdate ? { [editingPeriod]: current[editingPeriod] } : {}),
    }));
  }, [names]);

  const updateName = (period: PersonalPeriod, value: string) => {
    const draftValue = value.slice(0, MAX_PERSONAL_PERIOD_NAME_LENGTH);
    setDraftNames((current) => ({ ...current, [period]: draftValue }));

    const next = PersonalPeriodNamesSchema.parse({
      ...names,
      [period]: draftValue,
    });
    submittedNamesRef.current = next;
    onSave(next);
  };

  const finishEditing = () => {
    editingPeriodRef.current = null;
    const normalized = PersonalPeriodNamesSchema.parse(draftNames);
    setDraftNames({ ...normalized });
    if (!namesMatch(normalized, names)) {
      submittedNamesRef.current = normalized;
      onSave(normalized);
    }
  };

  return (
    <>
      <p className="settings-help">Changes save automatically.</p>
      <div className="personal-period-grid">
        {PERSONAL_PERIODS.map((period) => (
          <label className="personal-period-field" key={period}>
            <span>P{period}</span>
            <input
              type="text"
              aria-label={`Personal name for period ${period}`}
              autoComplete="off"
              maxLength={MAX_PERSONAL_PERIOD_NAME_LENGTH}
              placeholder="Class name"
              value={draftNames[period]}
              onFocus={() => {
                editingPeriodRef.current = period;
              }}
              onChange={(event) => updateName(period, event.target.value)}
              onBlur={finishEditing}
            />
          </label>
        ))}
      </div>
    </>
  );
}
