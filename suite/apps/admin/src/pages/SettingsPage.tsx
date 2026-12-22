import { useWorkspace } from '../workspace/WorkspaceContext';
import { PageHeader } from '../components/PageHeader';
import { Field, Input } from '../components/Form';
import { ThemesPage } from './ThemesPage';
import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { getTemplateDismissalTimes } from './dismissalTimes';

export function SettingsPage() {
  const workspace = useWorkspace();
  const { draft } = workspace;
  const location = useLocation();
  const ready = Boolean(draft);
  const dismissalTimes = getTemplateDismissalTimes(draft?.templates ?? []);
  useEffect(() => {
    if (ready && location.hash === '#themes')
      document.getElementById('themes')?.scrollIntoView({ block: 'start' });
  }, [ready, location.hash]);
  if (!draft) return null;
  const update = (field: string, value: string) =>
    workspace.updateDraft((current) => ({
      ...current,
      settings: { ...current.settings, [field]: value },
    }));
  return (
    <div className="page settings-page">
      <PageHeader title="Settings" description="School configuration and extension appearance." />
      <section className="school-configuration" aria-labelledby="school-settings-title">
        <h2 id="school-settings-title">School configuration</h2>
        <div className="school-settings-grid">
          <Field label="School name" hint="Managed by the school record.">
            <Input value={draft.settings.schoolName} readOnly />
          </Field>
          <Field label="Allowed email domain" hint="Enforced by Auth and the school record.">
            <Input value={draft.settings.emailDomain} readOnly />
          </Field>
          <Field label="Timezone" hint="Fixed to the IANA zone for daylight saving correctness.">
            <Input value={draft.settings.timezone} readOnly />
          </Field>
          <div className="field-pair">
            <Field
              label="Earliest validation boundary"
              hint="Blocks before this time trigger a warning."
            >
              <Input
                type="time"
                value={draft.settings.schoolDayStart}
                onChange={(event) => update('schoolDayStart', event.target.value)}
              />
            </Field>
            <Field
              label="Latest validation boundary"
              hint="Blocks after this time trigger a warning."
            >
              <Input
                type="time"
                value={draft.settings.schoolDayEnd}
                onChange={(event) => update('schoolDayEnd', event.target.value)}
              />
            </Field>
          </div>
        </div>
        <div
          className="dismissal-times"
          aria-label="Dismissal times derived from schedule templates"
        >
          <strong>Template dismissal times</strong>
          <span>Derived from each template’s final block; they do not set a weekday rotation.</span>
          <ul>
            {dismissalTimes.map((dismissal) => (
              <li key={dismissal.id}>
                <strong>{dismissal.label}</strong>
                <span>{dismissal.time}</span>
              </li>
            ))}
            {!dismissalTimes.length ? (
              <li>No A, B, or C schedule templates are configured.</li>
            ) : null}
          </ul>
        </div>
        <details className="settings-note">
          <summary>Technical details</summary>
          <p>
            School ID <code>{draft.settings.schoolId}</code> is fixed by the authenticated RLS scope
            and cannot be changed in this browser.
          </p>
        </details>
      </section>
      <ThemesPage embedded />
    </div>
  );
}
