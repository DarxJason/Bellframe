import { useState } from 'react';
import { BUILT_IN_THEME_PRESETS, type ExtensionTheme, type ThemeTokens } from '@bellframe/core';
import { useWorkspace } from '../workspace/WorkspaceContext';
import { contrastRatio } from '../domain/validation';
import { createId } from '../domain/model';
import { PageHeader } from '../components/PageHeader';
import { Icon } from '../components/Icon';
import { Field, Input, StatusDot } from '../components/Form';
import { BellframeMark } from '@bellframe/ui';

const tokenLabels: Record<keyof ThemeTokens, string> = {
  accent: 'Accent',
  background: 'Background',
  surface: 'Surface',
  primaryText: 'Primary text',
  secondaryText: 'Secondary text',
  border: 'Border',
  success: 'Success',
  warning: 'Warning',
  error: 'Error',
};

export function ThemesPage({ embedded = false }: { embedded?: boolean }) {
  const workspace = useWorkspace();
  const { draft } = workspace;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  if (!draft) return null;
  const effectiveSelectedId = draft.themes.some((theme) => theme.id === selectedId)
    ? selectedId
    : (draft.themes[0]?.id ?? null);
  const selected = draft.themes.find((theme) => theme.id === effectiveSelectedId) ?? null;
  const updateTheme = (updater: (theme: ExtensionTheme) => ExtensionTheme) => {
    if (!selected) return;
    workspace.updateDraft((current) => ({
      ...current,
      themes: current.themes.map((theme) => (theme.id === selected.id ? updater(theme) : theme)),
    }));
  };
  const add = () => {
    const id = createId('theme');
    workspace.updateDraft((current) => ({
      ...current,
      themes: [
        ...current.themes,
        {
          id,
          name: 'New theme',
          isEnabled: false,
          sortOrder: current.themes.length,
          tokens: {
            accent: '#3157a4',
            background: '#ffffff',
            surface: '#f7f9fc',
            primaryText: '#13213c',
            secondaryText: '#5c667a',
            border: '#d7dce5',
            success: '#18794e',
            warning: '#9a6700',
            error: '#b42318',
          },
        },
      ],
    }));
    setSelectedId(id);
  };
  const addPreset = (presetKey: ExtensionTheme['presetKey']) => {
    const preset = BUILT_IN_THEME_PRESETS.find((item) => item.presetKey === presetKey);
    if (!preset || draft.themes.some((theme) => theme.presetKey === presetKey)) return;
    const id = createId('theme');
    workspace.updateDraft((current) => ({
      ...current,
      themes: [
        ...current.themes,
        {
          id,
          presetKey: preset.presetKey,
          name: preset.name,
          tokens: { ...preset.tokens },
          isEnabled: true,
          sortOrder: current.themes.length,
        },
      ],
    }));
    setSelectedId(id);
  };
  const remove = () =>
    selected &&
    workspace.updateDraft((current) => ({
      ...current,
      themes: current.themes
        .filter((theme) => theme.id !== selected.id)
        .map((theme, index) => ({ ...theme, sortOrder: index })),
    }));
  const primaryContrast = selected
    ? contrastRatio(selected.tokens.primaryText, selected.tokens.background)
    : 0;
  const secondaryContrast = selected
    ? contrastRatio(selected.tokens.secondaryText, selected.tokens.background)
    : 0;
  return (
    <div className={embedded ? 'settings-themes' : 'page'} id="themes">
      <PageHeader
        title="Extension themes"
        level={embedded ? 2 : 1}
        description="Manage colors offered in Bellframe Extension. System automatically uses the Light or Dark palette. Changes go live when you publish."
        actions={
          <button className="button primary" type="button" onClick={add}>
            <Icon name="plus" /> Add theme
          </button>
        }
      />
      <div className="theme-workspace">
        <aside className="theme-list">
          <div className="list-heading">
            <strong>Admin themes</strong>
            <span>{draft.themes.length}</span>
          </div>
          {draft.themes.map((theme) => (
            <button
              type="button"
              key={theme.id}
              className={
                theme.id === effectiveSelectedId ? 'theme-list-row active' : 'theme-list-row'
              }
              onClick={() => setSelectedId(theme.id)}
            >
              <span className="theme-swatch" style={{ background: theme.tokens.accent }} />
              <span>
                <strong>{theme.name}</strong>
                <small>{theme.isEnabled ? 'Available when published' : 'Disabled'}</small>
              </span>
            </button>
          ))}
          <div className="list-heading">
            <strong>Built-in presets</strong>
            <span>{BUILT_IN_THEME_PRESETS.length}</span>
          </div>
          {BUILT_IN_THEME_PRESETS.map((preset) => {
            const added = draft.themes.some((theme) => theme.presetKey === preset.presetKey);
            return (
              <div className="theme-list-row" key={preset.presetKey}>
                <span className="theme-swatch" style={{ background: preset.tokens.accent }} />
                <span>
                  <strong>{preset.name}</strong>
                  <small>{added ? 'Added to this draft' : 'Available to edit'}</small>
                </span>
                <button
                  className="button secondary small"
                  type="button"
                  disabled={added}
                  onClick={() => addPreset(preset.presetKey)}
                  aria-label={`Add ${preset.name} preset`}
                >
                  {added ? 'Added' : 'Add'}
                </button>
              </div>
            );
          })}
        </aside>
        <section className="theme-editor">
          {selected ? (
            <>
              <div className="theme-meta">
                <Field label="Display name">
                  <Input
                    value={selected.name}
                    onChange={(event) =>
                      updateTheme((theme) => ({ ...theme, name: event.target.value }))
                    }
                  />
                </Field>
                <label className="check-field">
                  <input
                    type="checkbox"
                    checked={selected.isEnabled}
                    onChange={(event) =>
                      updateTheme((theme) => ({ ...theme, isEnabled: event.target.checked }))
                    }
                  />{' '}
                  Available in extension
                </label>
                <button className="button danger-quiet" type="button" onClick={remove}>
                  <Icon name="trash" /> Delete
                </button>
              </div>
              <div className="token-grid">
                {(Object.keys(tokenLabels) as (keyof ThemeTokens)[]).map((key) => (
                  <Field key={key} label={tokenLabels[key]}>
                    <div className="color-input">
                      <input
                        aria-label={`${tokenLabels[key]} color picker`}
                        type="color"
                        value={
                          /^#[0-9a-f]{6}$/i.test(selected.tokens[key])
                            ? selected.tokens[key]
                            : '#000000'
                        }
                        onChange={(event) =>
                          updateTheme((theme) => ({
                            ...theme,
                            tokens: { ...theme.tokens, [key]: event.target.value },
                          }))
                        }
                      />
                      <Input
                        aria-label={`${tokenLabels[key]} color value`}
                        value={selected.tokens[key]}
                        onChange={(event) =>
                          updateTheme((theme) => ({
                            ...theme,
                            tokens: { ...theme.tokens, [key]: event.target.value },
                          }))
                        }
                      />
                    </div>
                  </Field>
                ))}
              </div>
              <div className="contrast-results">
                <div>
                  <StatusDot tone={primaryContrast >= 4.5 ? 'good' : 'danger'}>
                    Primary text {primaryContrast.toFixed(2)}:1
                  </StatusDot>
                  <small>4.5:1 for WCAG AA text</small>
                </div>
                <div>
                  <StatusDot tone={secondaryContrast >= 4.5 ? 'good' : 'danger'}>
                    Secondary text {secondaryContrast.toFixed(2)}:1
                  </StatusDot>
                  <small>4.5:1 for WCAG AA text</small>
                </div>
              </div>
            </>
          ) : (
            <p className="empty-inline">
              No controlled themes yet. Add a theme to customize the extension.
            </p>
          )}
        </section>
        {selected ? (
          <aside className="theme-preview-sample" aria-label="Theme preview">
            <h3>Live sample</h3>
            <p>Preview this theme in Bellframe Extension.</p>
            <div
              className="theme-sample"
              style={{
                background: selected.tokens.background,
                color: selected.tokens.primaryText,
                borderColor: selected.tokens.border,
              }}
            >
              <BellframeMark />
              <h3>{draft.settings.schoolName}</h3>
              <span style={{ color: selected.tokens.secondaryText }}>Tuesday | A Day</span>
              <strong>Period 1P</strong>
              <b style={{ color: selected.tokens.accent }}>23:41</b>
              <small style={{ color: selected.tokens.secondaryText }}>remaining</small>
            </div>
          </aside>
        ) : null}
      </div>
    </div>
  );
}
