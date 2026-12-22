import { useMemo, useState, type CSSProperties } from 'react';
import {
  BUILT_IN_THEME_PRESETS,
  blocksForDivision,
  DEFAULT_USER_SETTINGS,
  evaluateSchedule,
  getDateInTimeZone,
  getHouseStandings,
  resolveTheme,
  zonedDateTimeToEpochMs,
  type Division,
  type ScheduleBlock,
  type ScheduleDay,
} from '@bellframe/core';
import { HouseLogo, PopupPreview, type BellframeTab } from '@bellframe/ui';
import { useWorkspace } from '../workspace/WorkspaceContext';
import { addDays, dateKey, parseDateKey, startOfWeek, weekKeys } from '../domain/model';
import { Field, Input, Select } from './Form';

type PreviewPreset =
  | 'auto'
  | 'before-school'
  | 'active-class'
  | 'passing'
  | 'lunch'
  | 'assembly'
  | 'exam'
  | 'after-school'
  | 'weekend'
  | 'no-school'
  | 'offline'
  | 'auth';

const presetLabels: Record<PreviewPreset, string> = {
  auto: 'Selected time',
  'before-school': 'Before school',
  'active-class': 'Active class',
  passing: 'Passing time',
  lunch: 'Lunch',
  assembly: 'Assembly',
  exam: 'Exam',
  'after-school': 'After school',
  weekend: 'Weekend',
  'no-school': 'No school',
  offline: 'Offline cache',
  auth: 'Authentication required',
};

const midpoint = (block: ScheduleBlock): string => {
  const [startHour = '0', startMinute = '0'] = block.startTime.split(':');
  const [endHour = '0', endMinute = '0'] = block.endTime.split(':');
  const minutes = Math.floor(
    (Number(startHour) * 60 + Number(startMinute) + Number(endHour) * 60 + Number(endMinute)) / 2,
  );
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
};

export function PreviewPanel() {
  const { draft, snapshot } = useWorkspace();
  const today = draft
    ? getDateInTimeZone(new Date(), draft.settings.timezone)
    : dateKey(new Date());
  const [selectedDate, setSelectedDate] = useState(today);
  const [selectedTime, setSelectedTime] = useState('09:12');
  const [mode, setMode] = useState<'draft' | 'published'>('draft');
  const [selectedVersion, setSelectedVersion] = useState('current');
  const [selectedTemplate, setSelectedTemplate] = useState('calendar');
  const [division, setDivision] = useState<Division>('us');
  const [preset, setPreset] = useState<PreviewPreset>('auto');
  const [activeTab, setActiveTab] = useState<BellframeTab>('time');
  const [theme, setTheme] = useState('light');

  const preview = useMemo(() => {
    const data =
      mode === 'published'
        ? selectedVersion === 'current'
          ? snapshot?.published
          : (snapshot?.publishedByVersion[selectedVersion] ?? snapshot?.published)
        : draft;
    if (!data) return null;
    let date = selectedDate;
    if (preset === 'weekend') {
      const monday = startOfWeek(parseDateKey(selectedDate));
      date = dateKey(addDays(monday, 5));
    }
    const fallbackMarker = data.markers.find((marker) => !marker.isSchoolDay) ?? data.markers[0];
    if (!fallbackMarker) return null;
    const resolveDay = (key: string): ScheduleDay => {
      const assignment = data.calendar.find((day) => day.date === key);
      const marker =
        data.markers.find((item) => item.id === assignment?.markerId) ?? fallbackMarker;
      const template = data.templates.find((item) => item.id === assignment?.templateId);
      const blocks =
        assignment?.overrideBlocks ?? (template ? blocksForDivision(template, division) : []);
      return {
        date: key,
        marker,
        blocks,
        ...(assignment?.templateId ? { templateId: assignment.templateId } : {}),
        ...(assignment?.note ? { note: assignment.note } : {}),
        ...(assignment?.noSchoolReason ? { noSchoolReason: assignment.noSchoolReason } : {}),
        ...(assignment?.overrideBlocks ? { isOverride: true } : {}),
      };
    };
    let day = resolveDay(date);
    if (selectedTemplate !== 'calendar') {
      const template = data.templates.find((item) => item.id === selectedTemplate);
      if (template)
        day = { ...day, blocks: blocksForDivision(template, division), templateId: template.id };
    }
    let clock = selectedTime;
    let isSchoolDay = day.marker.isSchoolDay;
    const blockType =
      preset === 'active-class'
        ? 'class'
        : preset === 'passing' || preset === 'lunch' || preset === 'assembly' || preset === 'exam'
          ? preset
          : null;
    if (blockType) {
      const target = day.blocks.find((block) => block.type === blockType);
      const demoBlock: ScheduleBlock = target ?? {
        id: `preview-${blockType}`,
        name:
          blockType === 'class' ? 'Period 1P' : blockType[0]?.toUpperCase() + blockType.slice(1),
        ...(blockType === 'class' ? { period: '1P' } : {}),
        type: blockType,
        startTime: '09:00',
        endTime: '09:48',
        sortOrder: 0,
      };
      if (!target) day = { ...day, blocks: [demoBlock] };
      clock = midpoint(demoBlock);
      isSchoolDay = true;
    }
    if (preset === 'before-school') clock = day.blocks[0] ? '06:30' : '07:00';
    if (preset === 'after-school') clock = '18:00';
    if (preset === 'no-school' || preset === 'weekend') isSchoolDay = false;
    const now = new Date(zonedDateTimeToEpochMs(date, clock, data.settings.timezone));
    const result = evaluateSchedule({
      now,
      timezone: data.settings.timezone,
      calendarDate: date,
      isSchoolDay,
      blocks: day.blocks,
    });
    const week = weekKeys(parseDateKey(date)).map(resolveDay);
    return { data, date, day: { ...day, marker: { ...day.marker, isSchoolDay } }, week, result };
  }, [
    division,
    draft,
    mode,
    preset,
    selectedDate,
    selectedTemplate,
    selectedTime,
    selectedVersion,
    snapshot,
  ]);

  if (!preview)
    return (
      <aside className="preview-panel">
        <div className="preview-empty">Preview loads with the workspace.</div>
      </aside>
    );
  const resolvedTheme = resolveTheme(theme, preview.data.themes, false);
  const selectedTheme = typeof resolvedTheme === 'string' ? null : resolvedTheme;
  const resolvedPresetKey = typeof resolvedTheme === 'string' ? resolvedTheme : null;
  const selectedPalette =
    selectedTheme?.tokens ??
    BUILT_IN_THEME_PRESETS.find((item) => item.presetKey === resolvedPresetKey)?.tokens;
  const themeStyle = selectedPalette
    ? ({
        '--preview-accent': selectedPalette.accent,
        '--preview-background': selectedPalette.background,
        '--preview-surface': selectedPalette.surface,
        '--preview-primary': selectedPalette.primaryText,
        '--preview-secondary': selectedPalette.secondaryText,
        '--preview-border': selectedPalette.border,
      } as CSSProperties)
    : undefined;

  return (
    <aside className="preview-panel" aria-label="Extension popup preview">
      <div className="preview-heading">
        <div>
          <strong>Extension preview</strong>
          <span>Shared popup | 380 x 580</span>
        </div>
        <span className={`mode-label ${mode}`}>{mode}</span>
      </div>
      <div className="preview-controls">
        <Field label="Date">
          <Input
            type="date"
            value={selectedDate}
            onChange={(event) => {
              setSelectedDate(event.target.value);
              setPreset('auto');
            }}
          />
        </Field>
        <Field label="Time">
          <Input
            type="time"
            value={selectedTime}
            onChange={(event) => {
              setSelectedTime(event.target.value);
              setPreset('auto');
            }}
          />
        </Field>
        <Field label="Version">
          <Select
            value={mode}
            onChange={(event) => setMode(event.target.value as 'draft' | 'published')}
          >
            <option value="draft">Draft</option>
            <option value="published">Published</option>
          </Select>
        </Field>
        <Field label="Theme">
          <Select value={theme} onChange={(event) => setTheme(event.target.value)}>
            {BUILT_IN_THEME_PRESETS.map((item) => (
              <option key={item.presetKey} value={item.presetKey}>
                {item.name}
              </option>
            ))}
            {preview.data.themes
              .filter((item) => item.isEnabled)
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
          </Select>
        </Field>
        <Field label="Schedule version">
          <Select
            value={selectedVersion}
            disabled={mode === 'draft'}
            onChange={(event) => setSelectedVersion(event.target.value)}
          >
            <option value="current">Current published</option>
            {Object.keys(snapshot?.publishedByVersion ?? {}).map((version) => (
              <option key={version} value={version}>
                Version {version}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Template">
          <Select
            value={selectedTemplate}
            onChange={(event) => setSelectedTemplate(event.target.value)}
          >
            <option value="calendar">Calendar assignment</option>
            {preview.data.templates.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Division">
          <Select
            value={division}
            onChange={(event) => setDivision(event.target.value as Division)}
          >
            <option value="us">Upper School</option>
            <option value="ms">Middle School</option>
          </Select>
        </Field>
      </div>
      <Field label="State preset" className="preview-preset">
        <Select value={preset} onChange={(event) => setPreset(event.target.value as PreviewPreset)}>
          {Object.entries(presetLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </Field>
      <div className={`popup-frame ${selectedPalette ? 'has-custom' : ''}`} style={themeStyle}>
        {preset === 'auth' ? (
          <div className="preview-auth">
            <div className="brand-lockup">
              <img className="brand-mark" src="/bellframe-icon.png" alt="" />
              <span>Bellframe</span>
            </div>
            <h3>Sign in to view today's schedule</h3>
            <p>Continue with your Example Academy Google account.</p>
            <button className="button primary" type="button">
              Continue with Google
            </button>
          </div>
        ) : (
          <PopupPreview
            day={preview.day}
            week={preview.week}
            result={preview.result}
            settings={{
              ...DEFAULT_USER_SETTINGS,
              visualStyle: 'basic',
              theme: selectedPalette ? 'light' : theme,
            }}
            todayDate={today}
            activeTab={activeTab}
            schoolName={preview.data.settings.schoolName}
            cacheState={preset === 'offline' ? 'offline' : 'live'}
            {...(preset === 'offline' ? { cacheMessage: 'Showing the last saved schedule.' } : {})}
            widgetsContent={
              <div className="preview-house-points">
                <h3>House points</h3>
                <ol>
                  {getHouseStandings(preview.data.quickLinks).map((house) => (
                    <li key={house.key} style={{ '--house-color': house.color } as CSSProperties}>
                      <span className="preview-house-rank">{house.rank}</span>
                      <HouseLogo
                        houseKey={house.key}
                        name={house.name}
                        className="preview-house-mark"
                      />
                      <span className="preview-house-name">{house.name}</span>
                      <strong>{house.points.toLocaleString()} pts</strong>
                    </li>
                  ))}
                </ol>
              </div>
            }
            onTabChange={setActiveTab}
            onSelectDate={setSelectedDate}
          />
        )}
      </div>
    </aside>
  );
}
