import { useSearchParams } from 'react-router-dom';
import type { CSSProperties } from 'react';
import { useLayoutEffect, useRef, useState } from 'react';
import { useWorkspace } from '../workspace/WorkspaceContext';
import { createId } from '../domain/model';
import { Icon } from '../components/Icon';
import { IconButton } from '../components/Form';
import { PageHeader } from '../components/PageHeader';
import { Dialog } from '../components/Dialog';
import { CalendarPage } from './CalendarPage';
import { TemplatesPage } from './TemplatesPage';
import { DayMarkersPage } from './DayMarkersPage';

export function SchedulePage() {
  const workspace = useWorkspace();
  const [params, setParams] = useSearchParams();
  const [libraryOpen, setLibraryOpen] = useState(false);
  const surface = useRef<HTMLDivElement>(null);
  const calendarScroll = useRef(0);
  const { draft } = workspace;
  const requestedMode = params.get('editor');
  const mode =
    requestedMode === 'templates' || requestedMode === 'markers' ? requestedMode : 'calendar';
  useLayoutEffect(() => {
    surface.current
      ?.closest('.workspace-content')
      ?.scrollTo({ top: mode === 'calendar' ? calendarScroll.current : 0 });
  }, [mode]);
  if (!draft) return null;
  const selectedTemplateId = params.get('template') ?? draft.templates[0]?.id ?? null;
  const rememberCalendar = () => {
    if (mode === 'calendar')
      calendarScroll.current = surface.current?.closest('.workspace-content')?.scrollTop ?? 0;
  };
  const editTemplate = (id: string) => {
    rememberCalendar();
    setParams({ editor: 'templates', template: id });
    setLibraryOpen(false);
  };
  const manageMarkers = () => {
    rememberCalendar();
    setParams({ editor: 'markers' });
    setLibraryOpen(false);
  };
  const addTemplate = () => {
    const id = createId('template');
    workspace.updateDraft((current) => ({
      ...current,
      templates: [
        ...current.templates,
        { id, name: 'Untitled template', description: '', isActive: true, blocks: [] },
      ],
    }));
    editTemplate(id);
  };
  const library = (
    <aside className="schedule-library" aria-label="Templates and day markers">
      <div className="library-mobile-header">
        <strong>Schedule library</strong>
        <IconButton label="Close schedule library" onClick={() => setLibraryOpen(false)}>
          <Icon name="close" />
        </IconButton>
      </div>
      <div className="library-heading">
        <h2>Templates</h2>
        <button className="text-link" type="button" onClick={addTemplate}>
          <Icon name="plus" /> New template
        </button>
      </div>
      <div className="library-items">
        {draft.templates.map((template) => {
          const color =
            draft.markers.find((marker) => template.name.startsWith(`${marker.code} `))?.color ??
            '#2866ce';
          return (
            <button
              type="button"
              key={template.id}
              className={`library-row ${mode === 'templates' && template.id === selectedTemplateId ? 'active' : ''} ${template.isActive ? '' : 'archived-row'}`}
              onClick={() => editTemplate(template.id)}
            >
              <span className="marker-code" style={{ '--marker-color': color } as CSSProperties}>
                {template.name.slice(0, 1)}
              </span>
              <span>
                {template.name}
                <small>{template.isActive ? '' : 'Archived'}</small>
              </span>
              <span className="library-count" aria-label={`${template.blocks.length} blocks`}>
                {template.blocks.length}
              </span>
            </button>
          );
        })}
        {!draft.templates.length ? (
          <p className="empty-inline">No templates yet. Create a reusable school day.</p>
        ) : null}
      </div>
      <div className="library-heading markers-heading">
        <h2>Day markers</h2>
        <button className="text-link" type="button" onClick={manageMarkers}>
          Manage markers
        </button>
      </div>
      <div className="library-items">
        {draft.markers.map((marker) => (
          <button
            className={`library-row ${marker.isActive ? '' : 'archived-row'}`}
            key={marker.id}
            type="button"
            onClick={manageMarkers}
          >
            <span
              className="marker-code"
              style={{ '--marker-color': marker.color } as CSSProperties}
            >
              {marker.code}
            </span>
            <span>
              {marker.name}
              <small>{marker.isActive ? '' : 'Archived'}</small>
            </span>
          </button>
        ))}
        {!draft.markers.length ? (
          <p className="empty-inline">No markers yet. Add one to begin assigning dates.</p>
        ) : null}
      </div>
    </aside>
  );
  return (
    <div className="page schedule-page" ref={surface}>
      <PageHeader
        title="Schedule"
        description="Assign dates and manage reusable school days."
        actions={
          <button
            className="button library-toggle"
            type="button"
            onClick={() => setLibraryOpen(true)}
          >
            <Icon name="template" /> Templates & markers
          </button>
        }
      />
      <div className={`schedule-workspace ${libraryOpen ? 'library-open' : ''}`}>
        {library}
        <div className="schedule-editor-surface">
          {mode !== 'calendar' ? (
            <div className="schedule-back">
              <button className="button" type="button" onClick={() => setParams({})}>
                <Icon name="left" /> Back to calendar
              </button>
              <span>
                {workspace.editor.calendar?.selectedDate
                  ? `Returns to ${workspace.editor.calendar.selectedDate}`
                  : 'Your calendar view is preserved'}
              </span>
            </div>
          ) : null}
          <div className={mode === 'calendar' ? 'calendar-slot' : 'calendar-slot is-hidden'}>
            <CalendarPage onEditTemplate={editTemplate} />
          </div>
          {mode === 'templates' ? (
            <TemplatesPage
              embedded
              selectedTemplateId={selectedTemplateId}
              onSelectTemplate={editTemplate}
            />
          ) : null}
          {mode === 'markers' ? <DayMarkersPage embedded /> : null}
        </div>
      </div>
      {libraryOpen ? (
        <Dialog
          title="Schedule library"
          onClose={() => setLibraryOpen(false)}
          className="library-drawer"
        >
          {library}
        </Dialog>
      ) : null}
    </div>
  );
}
