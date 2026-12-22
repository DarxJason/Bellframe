import { Fragment, useMemo, useState } from 'react';
import type { Division, ScheduleBlock } from '@bellframe/core';
import { useWorkspace } from '../workspace/WorkspaceContext';
import { createId, type AdminScheduleTemplate } from '../domain/model';
import {
  addMiddleSchoolSchedules,
  importLegacyBellframeSchedules,
} from '../domain/legacyBellframeImport';
import { validateAdminData } from '../domain/validation';
import { PageHeader } from '../components/PageHeader';
import { Icon } from '../components/Icon';
import {
  EmptyState,
  Field,
  IconButton,
  Input,
  Select,
  StatusDot,
  Textarea,
} from '../components/Form';
import { IssuePanel } from '../components/IssuePanel';
import { Dialog } from '../components/Dialog';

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

const normalizeOrder = (blocks: ScheduleBlock[]): ScheduleBlock[] =>
  blocks.map((block, index) => ({ ...block, sortOrder: index }));

export function TemplatesPage({
  embedded = false,
  selectedTemplateId,
  onSelectTemplate,
}: {
  embedded?: boolean;
  selectedTemplateId?: string | null;
  onSelectTemplate?: (id: string) => void;
}) {
  const workspace = useWorkspace();
  const { draft, dirty } = workspace;
  const [localSelectedId, setLocalSelectedId] = useState<string | null>(null);
  const [expandedBlock, setExpandedBlock] = useState<string | null>(null);
  const [division, setDivision] = useState<Division>('us');
  const [confirmFollowUs, setConfirmFollowUs] = useState(false);
  const selectedId = selectedTemplateId ?? localSelectedId;
  const setSelectedId = (id: string) => {
    setLocalSelectedId(id);
    onSelectTemplate?.(id);
  };
  const effectiveSelectedId = draft?.templates.some((template) => template.id === selectedId)
    ? selectedId
    : (draft?.templates[0]?.id ?? null);
  const selected = draft?.templates.find((template) => template.id === effectiveSelectedId) ?? null;
  const localIssues = useMemo(
    () =>
      draft
        ? validateAdminData(draft).filter((issue) =>
            selected ? issue.scope.startsWith(selected.name) : false,
          )
        : [],
    [draft, selected],
  );
  if (!draft) return null;

  // Block editing applies to the Upper School list or the template's own Middle School list.
  const blocksKey = division === 'ms' ? 'msBlocks' : 'blocks';
  const listOf = (template: AdminScheduleTemplate): ScheduleBlock[] =>
    (division === 'ms' ? template.msBlocks : template.blocks) ?? [];
  const msFollowsUs = division === 'ms' && !selected?.msBlocks;
  const selectedBlocks = selected ? listOf(selected) : [];

  const updateTemplate = (updater: (template: AdminScheduleTemplate) => AdminScheduleTemplate) => {
    if (!selected) return;
    workspace.updateDraft((current) => ({
      ...current,
      templates: current.templates.map((template) =>
        template.id === selected.id ? updater(template) : template,
      ),
    }));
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
    setSelectedId(id);
  };
  const importPreviousSchedules = () => {
    const result = importLegacyBellframeSchedules(draft);
    if (!result.addedMarkers && !result.addedTemplates) {
      workspace.setNotice('The original day markers and schedule templates are already present.');
      return;
    }
    workspace.updateDraft(() => result.data);
    const message = `Imported ${result.addedMarkers} day marker${result.addedMarkers === 1 ? '' : 's'} and ${result.addedTemplates} schedule template${result.addedTemplates === 1 ? '' : 's'} from the original schedule definitions.`;
    queueMicrotask(() => workspace.setNotice(message));
  };
  const setUpMiddleSchool = () => {
    const result = addMiddleSchoolSchedules(draft);
    const added = result.fromWebsite.length + result.copiedFromUpperSchool.length;
    if (!added && !result.cleanedLabels) {
      workspace.setNotice('Every template already has its own Middle School times.');
      return;
    }
    workspace.updateDraft(() => result.data);
    const parts = [
      result.fromWebsite.length
        ? `Middle School times from the sample schedules for ${result.fromWebsite.join(', ')}`
        : '',
      result.copiedFromUpperSchool.length
        ? `Upper School times copied to Middle School for ${result.copiedFromUpperSchool.join(', ')}`
        : '',
      result.cleanedLabels
        ? `${result.cleanedLabels} Upper School block${result.cleanedLabels === 1 ? '' : 's'} renamed or numbered`
        : '',
    ].filter(Boolean);
    queueMicrotask(() => workspace.setNotice(`${parts.join('. ')}. Review, then save.`));
  };
  const customizeMiddleSchool = () =>
    updateTemplate((template) => ({
      ...template,
      msBlocks: template.blocks.map((block) => ({ ...block, id: createId('block') })),
    }));
  const followUpperSchool = () => {
    updateTemplate((template) => {
      const next = { ...template };
      delete next.msBlocks;
      return next;
    });
    setConfirmFollowUs(false);
  };
  const copyTemplate = () => {
    if (!selected) return;
    const id = createId('template');
    const copy: AdminScheduleTemplate = {
      ...structuredClone(selected),
      id,
      name: `${selected.name} copy`,
      blocks: selected.blocks.map((block, index) => ({
        ...block,
        id: createId('block'),
        sortOrder: index,
      })),
      ...(selected.msBlocks
        ? {
            msBlocks: selected.msBlocks.map((block, index) => ({
              ...block,
              id: createId('block'),
              sortOrder: index,
            })),
          }
        : {}),
    };
    workspace.updateDraft((current) => ({ ...current, templates: [...current.templates, copy] }));
    setSelectedId(id);
  };
  const removeTemplate = () => {
    if (!selected) return;
    const used = draft.calendar.some((day) => day.templateId === selected.id);
    workspace.updateDraft((current) =>
      used
        ? {
            ...current,
            templates: current.templates.map((template) =>
              template.id === selected.id ? { ...template, isActive: false } : template,
            ),
          }
        : {
            ...current,
            templates: current.templates.filter((template) => template.id !== selected.id),
          },
    );
  };
  const addBlock = () =>
    updateTemplate((template) => {
      const blocks = listOf(template);
      const last = [...blocks].sort((left, right) => left.sortOrder - right.sortOrder).at(-1);
      const startTime = last?.endTime ?? draft.settings.schoolDayStart;
      const [hours = '8', minutes = '0'] = startTime.split(':');
      const endMinutes = Math.min(Number(hours) * 60 + Number(minutes) + 45, 23 * 60 + 59);
      return {
        ...template,
        [blocksKey]: [
          ...blocks,
          {
            id: createId('block'),
            name: 'New block',
            type: 'class',
            startTime,
            endTime: `${String(Math.floor(endMinutes / 60)).padStart(2, '0')}:${String(endMinutes % 60).padStart(2, '0')}`,
            sortOrder: blocks.length,
          },
        ],
      };
    });
  type EditableBlockField =
    'name' | 'type' | 'startTime' | 'endTime' | 'period' | 'courseLabel' | 'room';
  const updateBlock = (id: string, field: EditableBlockField, value: string) =>
    updateTemplate((template) => ({
      ...template,
      [blocksKey]: listOf(template).map((block) => {
        if (block.id !== id) return block;
        if (field === 'period' || field === 'courseLabel' || field === 'room') {
          return { ...block, [field]: value.trim() || undefined };
        }
        return { ...block, [field]: value };
      }),
    }));
  const moveBlock = (index: number, direction: -1 | 1) =>
    updateTemplate((template) => {
      const blocks = [...listOf(template)].sort((left, right) => left.sortOrder - right.sortOrder);
      const target = index + direction;
      if (target < 0 || target >= blocks.length) return template;
      [blocks[index], blocks[target]] = [blocks[target]!, blocks[index]!];
      return { ...template, [blocksKey]: normalizeOrder(blocks) };
    });
  const duplicateBlock = (block: ScheduleBlock) =>
    updateTemplate((template) => {
      const blocks = [...listOf(template)].sort((left, right) => left.sortOrder - right.sortOrder);
      const index = blocks.findIndex((item) => item.id === block.id);
      blocks.splice(index + 1, 0, { ...block, id: createId('block') });
      return { ...template, [blocksKey]: normalizeOrder(blocks) };
    });
  const removeBlock = (id: string) =>
    updateTemplate((template) => ({
      ...template,
      [blocksKey]: normalizeOrder(listOf(template).filter((block) => block.id !== id)),
    }));

  return (
    <div className={embedded ? 'embedded-editor templates-page' : 'page templates-page'}>
      <PageHeader
        title="Schedule templates"
        level={embedded ? 2 : 1}
        description="Build reusable days from ordered blocks. Gaps become passing time, and timing checks remain visible as suggestions."
        actions={
          <>
            <button className="button" type="button" onClick={importPreviousSchedules}>
              <Icon name="plus" /> Import original schedules
            </button>
            <button className="button" type="button" onClick={setUpMiddleSchool}>
              <Icon name="plus" /> Add Middle School times
            </button>
            <button className="button" type="button" onClick={copyTemplate} disabled={!selected}>
              <Icon name="copy" /> Copy template
            </button>
            <button className="button primary" type="button" onClick={addTemplate}>
              <Icon name="plus" /> New template
            </button>
          </>
        }
      />
      <div className="template-workspace">
        {!embedded ? (
          <aside className="template-list" aria-label="Schedule templates">
            <div className="list-heading">
              <strong>Templates</strong>
              <span>{draft.templates.length}</span>
            </div>
            {draft.templates.map((template) => (
              <button
                type="button"
                key={template.id}
                className={
                  template.id === effectiveSelectedId
                    ? 'template-list-row active'
                    : 'template-list-row'
                }
                onClick={() => setSelectedId(template.id)}
              >
                <span>
                  <strong>{template.name}</strong>
                  <small>
                    {template.blocks.length} {template.blocks.length === 1 ? 'block' : 'blocks'}
                    {template.msBlocks ? ' · US + MS' : ''}
                  </small>
                </span>
                <StatusDot tone={template.isActive ? 'good' : 'neutral'}>
                  {template.isActive ? 'Active' : 'Archived'}
                </StatusDot>
              </button>
            ))}
          </aside>
        ) : null}
        <section className="template-editor">
          {!selected ? (
            <EmptyState title="Create the first template">
              Add a reusable schedule, then build its ordered block list.
            </EmptyState>
          ) : (
            <>
              <div className="template-meta">
                <Field label="Template name">
                  <Input
                    value={selected.name}
                    onChange={(event) =>
                      updateTemplate((template) => ({ ...template, name: event.target.value }))
                    }
                  />
                </Field>
                <label className="check-field">
                  <input
                    type="checkbox"
                    checked={selected.isActive}
                    onChange={(event) =>
                      updateTemplate((template) => ({
                        ...template,
                        isActive: event.target.checked,
                      }))
                    }
                  />{' '}
                  Available for new dates
                </label>
                <div className="template-meta-actions">
                  {dirty ? (
                    <StatusDot tone="warning">Unsaved</StatusDot>
                  ) : (
                    <StatusDot tone="good">Saved</StatusDot>
                  )}
                  <button className="button danger-quiet" type="button" onClick={removeTemplate}>
                    <Icon name="trash" />{' '}
                    {draft.calendar.some((day) => day.templateId === selected.id)
                      ? 'Archive'
                      : 'Delete'}
                  </button>
                </div>
              </div>
              <IssuePanel issues={localIssues} />
              <div className="template-division">
                <div className="calendar-view-switch" aria-label="School division">
                  {(
                    [
                      ['us', 'Upper School'],
                      ['ms', 'Middle School'],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      className={division === value ? 'active' : ''}
                      type="button"
                      key={value}
                      aria-pressed={division === value}
                      onClick={() => setDivision(value)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {division === 'ms' && !msFollowsUs ? (
                  <button
                    className="button danger-quiet"
                    type="button"
                    onClick={() => setConfirmFollowUs(true)}
                  >
                    Use Upper School times
                  </button>
                ) : null}
              </div>
              {msFollowsUs ? (
                <EmptyState
                  title="Middle School uses the Upper School times"
                  action={
                    <button
                      className="button primary"
                      type="button"
                      onClick={customizeMiddleSchool}
                    >
                      Customize Middle School times
                    </button>
                  }
                >
                  Give this template its own Middle School times to edit them separately.
                </EmptyState>
              ) : (
                <>
                  <div className="block-table-wrap">
                    <table className="data-table editable block-table">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Block name</th>
                          <th>Type</th>
                          <th>Start</th>
                          <th>End</th>
                          <th>Period</th>
                          <th>
                            <span className="sr-only">Actions</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {[...selectedBlocks]
                          .sort((left, right) => left.sortOrder - right.sortOrder)
                          .map((block, index) => (
                            <Fragment key={block.id}>
                              <tr
                                className={expandedBlock === block.id ? 'expanded-block-row' : ''}
                              >
                                <td>
                                  <button
                                    className="block-details-toggle"
                                    type="button"
                                    aria-label={`Details for block ${index + 1}`}
                                    aria-expanded={expandedBlock === block.id}
                                    onClick={() =>
                                      setExpandedBlock(expandedBlock === block.id ? null : block.id)
                                    }
                                  >
                                    {index + 1}
                                    <Icon name="right" />
                                  </button>
                                </td>
                                <td>
                                  <Input
                                    aria-label={`Block ${index + 1} name`}
                                    value={block.name}
                                    onChange={(event) =>
                                      updateBlock(block.id, 'name', event.target.value)
                                    }
                                  />
                                </td>
                                <td>
                                  <Select
                                    aria-label={`Block ${index + 1} type`}
                                    value={block.type}
                                    onChange={(event) =>
                                      updateBlock(block.id, 'type', event.target.value)
                                    }
                                  >
                                    {blockTypes.map((type) => (
                                      <option key={type} value={type}>
                                        {type[0]?.toUpperCase()}
                                        {type.slice(1)}
                                      </option>
                                    ))}
                                  </Select>
                                </td>
                                <td>
                                  <Input
                                    aria-label={`${block.name} start time`}
                                    type="time"
                                    value={block.startTime}
                                    onChange={(event) =>
                                      updateBlock(block.id, 'startTime', event.target.value)
                                    }
                                  />
                                </td>
                                <td>
                                  <Input
                                    aria-label={`${block.name} end time`}
                                    type="time"
                                    value={block.endTime}
                                    onChange={(event) =>
                                      updateBlock(block.id, 'endTime', event.target.value)
                                    }
                                  />
                                </td>
                                <td>
                                  <Input
                                    aria-label={`${block.name} period`}
                                    value={block.period ?? ''}
                                    onChange={(event) =>
                                      updateBlock(block.id, 'period', event.target.value)
                                    }
                                  />
                                </td>
                                <td>
                                  <div className="row-actions">
                                    <IconButton
                                      label={`Move ${block.name} up`}
                                      disabled={index === 0}
                                      onClick={() => moveBlock(index, -1)}
                                    >
                                      <Icon name="up" />
                                    </IconButton>
                                    <IconButton
                                      label={`Move ${block.name} down`}
                                      disabled={index === selectedBlocks.length - 1}
                                      onClick={() => moveBlock(index, 1)}
                                    >
                                      <Icon name="down" />
                                    </IconButton>
                                    <IconButton
                                      label={`Duplicate ${block.name}`}
                                      onClick={() => duplicateBlock(block)}
                                    >
                                      <Icon name="copy" />
                                    </IconButton>
                                    <IconButton
                                      label={`Delete ${block.name}`}
                                      onClick={() => removeBlock(block.id)}
                                    >
                                      <Icon name="trash" />
                                    </IconButton>
                                  </div>
                                </td>
                              </tr>
                              {expandedBlock === block.id ? (
                                <tr className="block-detail-row">
                                  <td colSpan={7}>
                                    <div className="form-grid two">
                                      <Field label="Course label">
                                        <Input
                                          aria-label={`${block.name} course label`}
                                          value={block.courseLabel ?? ''}
                                          onChange={(event) =>
                                            updateBlock(block.id, 'courseLabel', event.target.value)
                                          }
                                        />
                                      </Field>
                                      <Field label="Room">
                                        <Input
                                          aria-label={`${block.name} room`}
                                          value={block.room ?? ''}
                                          onChange={(event) =>
                                            updateBlock(block.id, 'room', event.target.value)
                                          }
                                        />
                                      </Field>
                                    </div>
                                  </td>
                                </tr>
                              ) : null}
                            </Fragment>
                          ))}
                      </tbody>
                    </table>
                  </div>
                  <button className="add-row-button" type="button" onClick={addBlock}>
                    <Icon name="plus" /> Add block
                  </button>
                </>
              )}
              <div className="template-notes">
                <Field label="Template notes" hint="Internal notes are not shown in the extension.">
                  <Textarea
                    rows={3}
                    value={selected.description ?? ''}
                    onChange={(event) =>
                      updateTemplate((template) => ({
                        ...template,
                        description: event.target.value,
                      }))
                    }
                  />
                </Field>
              </div>
            </>
          )}
        </section>
      </div>
      {confirmFollowUs ? (
        <Dialog
          title="Use Upper School times?"
          description="Middle School will follow this template's Upper School blocks. Its separate Middle School times are removed from the draft."
          onClose={() => setConfirmFollowUs(false)}
        >
          <div className="dialog-actions">
            <button className="button" type="button" onClick={() => setConfirmFollowUs(false)}>
              Keep Middle School times
            </button>
            <span className="dialog-spacer" />
            <button className="button danger" type="button" onClick={followUpperSchool}>
              Use Upper School times
            </button>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}
