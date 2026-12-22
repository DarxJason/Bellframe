import { useState, type CSSProperties } from 'react';
import { getDateInTimeZone, type CalendarDay, type ScheduleBlock } from '@bellframe/core';
import { useWorkspace } from '../workspace/WorkspaceContext';
import { addDays, createId, dateKey, parseDateKey, startOfWeek, weekKeys } from '../domain/model';
import { assignRange, dateRange } from '../domain/calendarOperations';
import { Icon } from '../components/Icon';
import { Field, IconButton, Input, Select, StatusDot, Textarea } from '../components/Form';
import { Dialog } from '../components/Dialog';

const normalizeBlocks = (blocks: ScheduleBlock[]) =>
  blocks.map((block, sortOrder) => ({ ...block, sortOrder }));
const formatDate = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-US', options).format(parseDateKey(date));
const blockTypes: ScheduleBlock['type'][] = [
  'class',
  'passing',
  'lunch',
  'advisory',
  'assembly',
  'exam',
  'break',
  'special',
];

export function CalendarPage({ onEditTemplate }: { onEditTemplate: (id: string) => void }) {
  const workspace = useWorkspace();
  const { draft, editor } = workspace;
  const today = getDateInTimeZone(new Date(), draft?.settings.timezone ?? 'America/New_York');
  const calendar = editor.calendar ?? {
    view: 'month' as const,
    anchor: today,
    selectedDate: today,
  };
  const { view, selectedDate } = calendar;
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [rangeOpen, setRangeOpen] = useState(false);
  const [rangeStart, setRangeStart] = useState(today);
  const [rangeEnd, setRangeEnd] = useState(today);
  const [rangeMarker, setRangeMarker] = useState('');
  const [rangeTemplate, setRangeTemplate] = useState('keep');
  const [duplicateOpen, setDuplicateOpen] = useState(false);
  const [overrideMinimized, setOverrideMinimized] = useState(false);
  if (!draft) return null;
  const setCalendar = (patch: Partial<typeof calendar>) =>
    workspace.updateEditor((current) => ({
      ...current,
      calendar: { ...(current.calendar ?? calendar), ...patch },
    }));
  const anchor = parseDateKey(calendar.anchor);
  const keys = weekKeys(view === 'week' ? anchor : parseDateKey(selectedDate));
  const dayByDate = new Map(draft.calendar.map((day) => [day.date, day]));
  const markerById = new Map(draft.markers.map((marker) => [marker.id, marker]));
  const noSchoolMarker = draft.markers.find((marker) => !marker.isSchoolDay && marker.isActive);
  const monthStart = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const monthKeys = Array.from({ length: 42 }, (_, index) =>
    dateKey(addDays(startOfWeek(monthStart), index)),
  );
  const selectedDay = dayByDate.get(selectedDate);
  const selectedMarker = selectedDay ? markerById.get(selectedDay.markerId) : undefined;
  const selectedTemplate = draft.templates.find((item) => item.id === selectedDay?.templateId);
  const selectedBlocks = [...(selectedDay?.overrideBlocks ?? selectedTemplate?.blocks ?? [])].sort(
    (a, b) => a.sortOrder - b.sortOrder,
  );
  const selectedTitle = formatDate(selectedDate, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
  const calendarTitle =
    view === 'month'
      ? new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(monthStart)
      : view === 'day'
        ? formatDate(selectedDate, { month: 'long', day: 'numeric', year: 'numeric' })
        : `${formatDate(keys[0]!, { month: 'short', day: 'numeric' })} – ${formatDate(keys[6]!, { month: 'short', day: 'numeric', year: 'numeric' })}`;
  const moveCalendar = (direction: -1 | 1) => {
    if (view === 'month')
      setCalendar({
        anchor: dateKey(new Date(anchor.getFullYear(), anchor.getMonth() + direction, 1)),
      });
    else if (view === 'day') {
      const next = dateKey(addDays(parseDateKey(selectedDate), direction));
      setCalendar({ anchor: next, selectedDate: next });
    } else setCalendar({ anchor: dateKey(addDays(anchor, direction * 7)) });
  };
  const selectDate = (date: string) => {
    setCalendar({ selectedDate: date });
    setInspectorOpen(window.matchMedia('(max-width: 900px)').matches);
  };
  const patchDay = (date: string, patch: Partial<CalendarDay>) => {
    if (patch.markerId === '') {
      clearDay(date);
      return;
    }
    workspace.updateDraft((current) => {
      const existing = current.calendar.find((day) => day.date === date);
      if (!existing && !patch.markerId) return current;
      const next: CalendarDay = {
        ...(existing ?? { date, markerId: patch.markerId! }),
        ...patch,
        draftState: 'draft',
      };
      const marker = current.markers.find((item) => item.id === next.markerId);
      if (marker && !marker.isSchoolDay) {
        next.templateId = undefined;
        next.overrideBlocks = undefined;
      }
      return {
        ...current,
        calendar: [...current.calendar.filter((day) => day.date !== date), next].sort((a, b) =>
          a.date.localeCompare(b.date),
        ),
      };
    });
  };
  const clearDay = (date: string) =>
    workspace.updateDraft((current) => ({
      ...current,
      calendar: current.calendar.filter((day) => day.date !== date),
    }));
  const duplicateWeek = () => {
    workspace.updateDraft((current) => {
      const target = addDays(parseDateKey(keys[0]!), 7);
      const copies = keys.flatMap((key, index) => {
        const source = current.calendar.find((day) => day.date === key);
        return source
          ? [
              {
                ...structuredClone(source),
                date: dateKey(addDays(target, index)),
                draftState: 'draft' as const,
              },
            ]
          : [];
      });
      const dates = new Set(copies.map((day) => day.date));
      return {
        ...current,
        calendar: [...current.calendar.filter((day) => !dates.has(day.date)), ...copies].sort(
          (a, b) => a.date.localeCompare(b.date),
        ),
      };
    });
    setDuplicateOpen(false);
    workspace.setNotice('Copied assigned dates to the next week. Save or publish when ready.');
  };
  const rangeDates = dateRange(rangeStart, rangeEnd);
  const applyRange = () => {
    if (!rangeDates || !rangeMarker) return;
    workspace.updateDraft((current) =>
      assignRange(current, rangeDates, rangeMarker, rangeTemplate),
    );
    setRangeOpen(false);
    workspace.setNotice(`Updated ${rangeDates.length} dates in the draft.`);
  };
  const openOverride = () =>
    workspace.updateEditor((current) => ({
      ...current,
      override: { date: selectedDate, blocks: structuredClone(selectedBlocks), changed: false },
    }));
  const override = editor.override;
  const updateOverride = (updater: (blocks: ScheduleBlock[]) => ScheduleBlock[]) =>
    workspace.updateEditor((current) =>
      current.override
        ? {
            ...current,
            override: {
              ...current.override,
              blocks: updater(current.override.blocks),
              changed: true,
            },
          }
        : current,
    );
  const closeOverride = () =>
    workspace.updateEditor((current) => ({ ...current, override: undefined }));
  const applyOverride = () => {
    if (!override) return;
    patchDay(override.date, { overrideBlocks: normalizeBlocks(override.blocks) });
    closeOverride();
  };
  const convertOverride = () => {
    if (!override || !override.blocks.length) return;
    const id = createId('template');
    workspace.updateDraft((current) => ({
      ...current,
      templates: [
        ...current.templates,
        {
          id,
          name: `Override ${override.date}`,
          description: `Created from the one-off override on ${override.date}.`,
          isActive: true,
          blocks: normalizeBlocks(
            override.blocks.map((block) => ({ ...block, id: createId('block') })),
          ),
        },
      ],
      calendar: current.calendar.map((day) =>
        day.date === override.date
          ? { ...day, templateId: id, overrideBlocks: undefined, draftState: 'draft' }
          : day,
      ),
    }));
    closeOverride();
  };
  const closePendingOverride = () => {
    if (override?.changed) {
      workspace.setNotice(
        'Your unfinished override is retained. Reopen it to apply or discard the changes.',
      );
      setOverrideMinimized(true);
    } else closeOverride();
  };
  // Minimize keeps unfinished input in the recoverable workspace state.
  const overrideIsOpen = Boolean(override) && !overrideMinimized;
  const inspector = (
    <aside className="date-inspector" aria-label="Selected date editor">
      <div className="inspector-heading">
        <h2>{selectedTitle}</h2>
        <IconButton
          className="inspector-close"
          label="Close date editor"
          onClick={() => setInspectorOpen(false)}
        >
          <Icon name="close" />
        </IconButton>
      </div>
      <StatusDot tone={selectedMarker?.isSchoolDay ? 'good' : 'neutral'}>
        {selectedMarker ? (selectedMarker.isSchoolDay ? 'School day' : 'No school') : 'Unassigned'}
      </StatusDot>
      <div className="inspector-fields">
        <Field label="Day marker">
          <div className="marker-select">
            {selectedMarker ? (
              <span
                className="marker-code"
                aria-hidden="true"
                style={{ '--marker-color': selectedMarker.color } as CSSProperties}
              >
                {selectedMarker.code}
              </span>
            ) : null}
            <Select
              value={selectedDay?.markerId ?? ''}
              onChange={(event) => patchDay(selectedDate, { markerId: event.target.value })}
            >
              <option value="">Unassigned</option>
              {draft.markers.map((marker) => (
                <option key={marker.id} value={marker.id} disabled={!marker.isActive}>
                  {marker.code} - {marker.name}
                  {marker.isActive ? '' : ' (archived)'}
                </option>
              ))}
            </Select>
          </div>
        </Field>
        <div className="inspector-template">
          <Field label="Schedule template">
            <Select
              value={selectedDay?.templateId ?? ''}
              disabled={!selectedMarker?.isSchoolDay}
              onChange={(event) =>
                patchDay(selectedDate, {
                  templateId: event.target.value || undefined,
                  overrideBlocks: undefined,
                })
              }
            >
              <option value="">No template</option>
              {draft.templates.map((template) => (
                <option key={template.id} value={template.id} disabled={!template.isActive}>
                  {template.name}
                </option>
              ))}
            </Select>
          </Field>
          {selectedTemplate ? (
            <button
              className="button compact"
              type="button"
              onClick={() => {
                setInspectorOpen(false);
                onEditTemplate(selectedTemplate.id);
              }}
            >
              Edit template
            </button>
          ) : null}
        </div>
        <Field label={selectedMarker?.isSchoolDay ? 'Administrator note' : 'No-school reason'}>
          <Textarea
            rows={3}
            disabled={!selectedDay}
            value={
              selectedMarker?.isSchoolDay
                ? (selectedDay?.note ?? '')
                : (selectedDay?.noSchoolReason ?? '')
            }
            onChange={(event) =>
              patchDay(
                selectedDate,
                selectedMarker?.isSchoolDay
                  ? { note: event.target.value }
                  : { noSchoolReason: event.target.value },
              )
            }
          />
        </Field>
      </div>
      <div className="inspector-blocks">
        <h3>Schedule blocks</h3>
        {selectedMarker?.isSchoolDay && selectedBlocks.length ? (
          <ol>
            {selectedBlocks.map((block, index) => (
              <li key={block.id}>
                <span>{index + 1}</span>
                <strong>{block.name}</strong>
                <time>
                  {block.startTime} – {block.endTime}
                </time>
              </li>
            ))}
          </ol>
        ) : (
          <p className="empty-inline">
            {selectedMarker && !selectedMarker.isSchoolDay
              ? 'No classes scheduled.'
              : 'Assign a template to see its blocks.'}
          </p>
        )}
      </div>
      <button
        className="button override-button"
        type="button"
        disabled={!selectedDay?.templateId && !selectedDay?.overrideBlocks}
        onClick={() => {
          if (override) setOverrideMinimized(false);
          else {
            setOverrideMinimized(false);
            openOverride();
          }
        }}
      >
        Edit one-off override
      </button>
      <div className="inspector-actions">
        <button
          className="button"
          type="button"
          disabled={!noSchoolMarker}
          onClick={() =>
            noSchoolMarker &&
            patchDay(selectedDate, {
              markerId: noSchoolMarker.id,
              noSchoolReason: selectedDay?.noSchoolReason || 'No school',
            })
          }
        >
          <Icon name="calendar" /> Mark no school
        </button>
        <button
          className="button danger-quiet"
          type="button"
          disabled={!selectedDay}
          onClick={() => clearDay(selectedDate)}
        >
          <Icon name="trash" /> Clear assignment
        </button>
      </div>
    </aside>
  );
  return (
    <div className={`calendar-workspace ${inspectorOpen ? 'inspector-open' : ''}`}>
      <section className="calendar-canvas" aria-label="Schedule calendar">
        <div className="calendar-toolbar">
          <div className="week-nav">
            <IconButton label={`Previous ${view}`} onClick={() => moveCalendar(-1)}>
              <Icon name="left" />
            </IconButton>
            <strong>{calendarTitle}</strong>
            <IconButton label={`Next ${view}`} onClick={() => moveCalendar(1)}>
              <Icon name="right" />
            </IconButton>
          </div>
          <details className="calendar-jump">
            <summary className="icon-button" aria-label="Jump to date">
              <Icon name="calendar" />
            </summary>
            <div>
              <label htmlFor="calendar-jump">Jump to date</label>
              <Input
                id="calendar-jump"
                type="date"
                value={selectedDate}
                onInput={(event) => {
                  const date = event.currentTarget.value;
                  if (date && dateRange(date, date))
                    setCalendar({ selectedDate: date, anchor: date });
                }}
              />
            </div>
          </details>
          <button
            className="button"
            type="button"
            onClick={() => setCalendar({ selectedDate: today, anchor: today })}
          >
            Today
          </button>
          <div className="calendar-view-switch" aria-label="Calendar view">
            {(['month', 'week', 'day'] as const).map((mode) => (
              <button
                className={view === mode ? 'active' : ''}
                type="button"
                key={mode}
                aria-pressed={view === mode}
                onClick={() => setCalendar({ view: mode, anchor: selectedDate })}
              >
                {mode[0]?.toUpperCase()}
                {mode.slice(1)}
              </button>
            ))}
          </div>
          <div className="calendar-tools">
            <button className="button" type="button" onClick={() => setRangeOpen(true)}>
              Apply range
            </button>
            <button className="button" type="button" onClick={() => setDuplicateOpen(true)}>
              Duplicate week
            </button>
          </div>
        </div>
        <div className="calendar-mobile-selection">
          <button
            className="text-link inspector-toggle"
            type="button"
            onClick={() => setInspectorOpen(true)}
          >
            Edit selected date
          </button>
        </div>
        {view === 'month' ? (
          <section className="calendar-month" aria-label={calendarTitle}>
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((label) => (
              <span className="calendar-month-heading" key={label}>
                {label}
              </span>
            ))}
            {monthKeys.map((key) => {
              const date = parseDateKey(key);
              const day = dayByDate.get(key);
              const marker = day ? markerById.get(day.markerId) : undefined;
              const template = draft.templates.find((item) => item.id === day?.templateId);
              return (
                <button
                  className={`calendar-month-day ${date.getMonth() === monthStart.getMonth() ? '' : 'outside'} ${key === selectedDate ? 'selected' : ''} ${key === today ? 'is-today' : ''}`}
                  type="button"
                  key={key}
                  data-calendar-date={key}
                  tabIndex={
                    key === (monthKeys.includes(selectedDate) ? selectedDate : dateKey(monthStart))
                      ? 0
                      : -1
                  }
                  aria-label={`${key}, ${marker?.name ?? 'Unassigned'}${template ? `, ${template.name}` : ''}`}
                  aria-pressed={key === selectedDate}
                  onClick={() => selectDate(key)}
                  onKeyDown={(event) => {
                    const offsets: Record<string, number> = {
                      ArrowLeft: -1,
                      ArrowRight: 1,
                      ArrowUp: -7,
                      ArrowDown: 7,
                    };
                    let next: string;
                    if (event.key in offsets) next = dateKey(addDays(date, offsets[event.key]!));
                    else if (event.key === 'Home') next = dateKey(startOfWeek(date));
                    else if (event.key === 'End') next = dateKey(addDays(startOfWeek(date), 6));
                    else return;
                    event.preventDefault();
                    const nextDate = parseDateKey(next);
                    setCalendar({
                      selectedDate: next,
                      ...(nextDate.getMonth() !== monthStart.getMonth() ||
                      nextDate.getFullYear() !== monthStart.getFullYear()
                        ? { anchor: next }
                        : {}),
                    });
                    requestAnimationFrame(() =>
                      document
                        .querySelector<HTMLButtonElement>(`button[data-calendar-date="${next}"]`)
                        ?.focus(),
                    );
                  }}
                >
                  <span className="calendar-date-number">{date.getDate()}</span>
                  {marker ? (
                    <span
                      className="calendar-assignment"
                      style={{ '--marker-color': marker.color } as CSSProperties}
                    >
                      <strong>{marker.code}</strong>
                      <span>
                        {marker.isSchoolDay
                          ? (template?.name ?? 'No template')
                          : (day?.noSchoolReason ?? marker.name)}
                      </span>
                    </span>
                  ) : (
                    <em>Unassigned</em>
                  )}
                  {day?.overrideBlocks ? (
                    <small className="override-indicator">Override</small>
                  ) : null}
                </button>
              );
            })}
          </section>
        ) : view === 'week' ? (
          <div className="calendar-week-list">
            {keys.map((key) => {
              const day = dayByDate.get(key);
              const marker = day ? markerById.get(day.markerId) : undefined;
              const template = draft.templates.find((item) => item.id === day?.templateId);
              return (
                <button
                  type="button"
                  key={key}
                  className={`calendar-week-day ${key === selectedDate ? 'selected' : ''}`}
                  aria-pressed={key === selectedDate}
                  onClick={() => selectDate(key)}
                >
                  <span className="week-date">
                    <strong>{formatDate(key, { weekday: 'short' })}</strong>
                    <span>{formatDate(key, { month: 'short', day: 'numeric' })}</span>
                  </span>
                  <span
                    className="marker-code"
                    style={{ '--marker-color': marker?.color ?? '#637085' } as CSSProperties}
                  >
                    {marker?.code ?? '—'}
                  </span>
                  <span className="week-assignment">
                    <strong>{marker?.name ?? 'Unassigned'}</strong>
                    <span>
                      {template?.name ?? day?.noSchoolReason ?? 'Select a marker and template'}
                    </span>
                  </span>
                  <Icon name="right" />
                </button>
              );
            })}
          </div>
        ) : (
          <div className="calendar-day-timetable">
            <h2>{selectedTitle}</h2>
            <p>
              {selectedMarker?.name ?? 'Unassigned'}
              {selectedTemplate ? ` · ${selectedTemplate.name}` : ''}
            </p>
            {selectedBlocks.length ? (
              <ol>
                {selectedBlocks.map((block) => (
                  <li key={block.id}>
                    <strong>{block.name}</strong>
                    <span>
                      {block.startTime} – {block.endTime}
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="empty-inline">
                {selectedMarker && !selectedMarker.isSchoolDay
                  ? selectedDay?.noSchoolReason || 'No classes scheduled.'
                  : 'Choose a day marker and schedule template in the date editor.'}
              </p>
            )}
          </div>
        )}
        {override?.changed ? (
          <div className="pending-override" role="status">
            <span>Unfinished override for {override.date} — retained on this device.</span>
            <button
              className="button compact"
              type="button"
              onClick={() => setOverrideMinimized(false)}
            >
              Resume override
            </button>
          </div>
        ) : null}
      </section>
      <div className="desktop-date-inspector">{inspector}</div>
      {inspectorOpen ? (
        <Dialog
          title="Edit selected date"
          onClose={() => setInspectorOpen(false)}
          className="inspector-drawer"
        >
          {inspector}
        </Dialog>
      ) : null}
      {rangeOpen ? (
        <Dialog
          title="Apply across a date range"
          description="Update up to 366 inclusive dates. Existing notes are preserved."
          onClose={() => setRangeOpen(false)}
        >
          <div className="form-grid two">
            <Field label="Start">
              <Input
                type="date"
                value={rangeStart}
                onInput={(event) => setRangeStart(event.currentTarget.value)}
              />
            </Field>
            <Field label="End">
              <Input
                type="date"
                value={rangeEnd}
                onInput={(event) => setRangeEnd(event.currentTarget.value)}
              />
            </Field>
            <Field label="Marker">
              <Select value={rangeMarker} onChange={(event) => setRangeMarker(event.target.value)}>
                <option value="">Choose marker</option>
                {draft.markers
                  .filter((marker) => marker.isActive)
                  .map((marker) => (
                    <option key={marker.id} value={marker.id}>
                      {marker.code} - {marker.name}
                    </option>
                  ))}
              </Select>
            </Field>
            <Field label="Template">
              <Select
                value={rangeTemplate}
                disabled={Boolean(rangeMarker) && !markerById.get(rangeMarker)?.isSchoolDay}
                onChange={(event) => setRangeTemplate(event.target.value)}
              >
                <option value="keep">Keep existing template</option>
                <option value="">No template (clear assignment)</option>
                {draft.templates
                  .filter((template) => template.isActive)
                  .map((template) => (
                    <option key={template.id} value={template.id}>
                      {template.name}
                    </option>
                  ))}
              </Select>
            </Field>
          </div>
          {!rangeDates ? (
            <p className="field-error" role="alert">
              Choose valid start/end dates in order, covering no more than 366 days.
            </p>
          ) : (
            <p className="table-note">
              {rangeDates.length} date{rangeDates.length === 1 ? '' : 's'} selected.{' '}
              {rangeMarker && !markerById.get(rangeMarker)?.isSchoolDay
                ? 'No-school assignments clear templates and overrides.'
                : rangeTemplate === 'keep'
                  ? 'Existing templates and overrides are kept for school days.'
                  : 'Changing the template clears one-off overrides on those dates.'}
            </p>
          )}
          <div className="dialog-actions">
            <button className="button" type="button" onClick={() => setRangeOpen(false)}>
              Cancel
            </button>
            <span className="dialog-spacer" />
            <button
              className="button primary"
              type="button"
              disabled={!rangeDates || !rangeMarker}
              onClick={applyRange}
            >
              Apply range
            </button>
          </div>
        </Dialog>
      ) : null}
      {duplicateOpen ? (
        <Dialog
          title="Duplicate to next week?"
          description={`Copy assigned dates from ${formatDate(keys[0]!, { month: 'short', day: 'numeric' })} – ${formatDate(keys[6]!, { month: 'short', day: 'numeric' })}. Existing assignments on the matching dates next week will be replaced.`}
          onClose={() => setDuplicateOpen(false)}
        >
          <div className="dialog-actions">
            <button className="button" type="button" onClick={() => setDuplicateOpen(false)}>
              Cancel
            </button>
            <span className="dialog-spacer" />
            <button className="button primary" type="button" onClick={duplicateWeek}>
              Duplicate week
            </button>
          </div>
        </Dialog>
      ) : null}
      {overrideIsOpen && override ? (
        <Dialog
          title="One-off override"
          description={`${formatDate(override.date, { weekday: 'long', month: 'long', day: 'numeric' })} · Changes only this date.`}
          onClose={closePendingOverride}
          className="override-dialog"
        >
          <div className="override-block-list">
            <div className="override-row header">
              <span>Name</span>
              <span>Type</span>
              <span>Start</span>
              <span>End</span>
              <span />
            </div>
            {override.blocks.map((block, index) => (
              <div className="override-row" key={block.id}>
                <Input
                  aria-label={`Override block ${index + 1} name`}
                  value={block.name}
                  onChange={(event) =>
                    updateOverride((blocks) =>
                      blocks.map((item) =>
                        item.id === block.id ? { ...item, name: event.target.value } : item,
                      ),
                    )
                  }
                />
                <Select
                  aria-label={`Override block ${index + 1} type`}
                  value={block.type}
                  onChange={(event) =>
                    updateOverride((blocks) =>
                      blocks.map((item) =>
                        item.id === block.id
                          ? { ...item, type: event.target.value as ScheduleBlock['type'] }
                          : item,
                      ),
                    )
                  }
                >
                  {blockTypes.map((type) => (
                    <option key={type}>{type}</option>
                  ))}
                </Select>
                <Input
                  aria-label={`Override block ${index + 1} start`}
                  type="time"
                  value={block.startTime}
                  onChange={(event) =>
                    updateOverride((blocks) =>
                      blocks.map((item) =>
                        item.id === block.id ? { ...item, startTime: event.target.value } : item,
                      ),
                    )
                  }
                />
                <Input
                  aria-label={`Override block ${index + 1} end`}
                  type="time"
                  value={block.endTime}
                  onChange={(event) =>
                    updateOverride((blocks) =>
                      blocks.map((item) =>
                        item.id === block.id ? { ...item, endTime: event.target.value } : item,
                      ),
                    )
                  }
                />
                <IconButton
                  label={`Delete override block ${index + 1}`}
                  onClick={() =>
                    updateOverride((blocks) => blocks.filter((item) => item.id !== block.id))
                  }
                >
                  <Icon name="trash" />
                </IconButton>
              </div>
            ))}
          </div>
          <button
            className="add-row-button"
            type="button"
            onClick={() =>
              updateOverride((blocks) => [
                ...blocks,
                {
                  id: createId('override-block'),
                  name: 'Special event',
                  type: 'special',
                  startTime: '09:00',
                  endTime: '09:30',
                  sortOrder: blocks.length,
                },
              ])
            }
          >
            <Icon name="plus" /> Add block
          </button>
          <div className="dialog-actions">
            <button
              className="button"
              type="button"
              disabled={!override.blocks.length}
              onClick={convertOverride}
            >
              Convert to template
            </button>
            <button
              className="button danger-quiet"
              type="button"
              onClick={() => {
                patchDay(override.date, { overrideBlocks: undefined });
                closeOverride();
              }}
            >
              Clear override
            </button>
            <button className="button" type="button" onClick={closeOverride}>
              Discard pending edits
            </button>
            <span className="dialog-spacer" />
            <button className="button primary" type="button" onClick={applyOverride}>
              Apply override
            </button>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}
