import { useWorkspace } from '../workspace/WorkspaceContext';
import { createId } from '../domain/model';
import { PageHeader } from '../components/PageHeader';
import { Icon } from '../components/Icon';
import { IconButton, Input, StatusDot } from '../components/Form';

export function DayMarkersPage({ embedded = false }: { embedded?: boolean }) {
  const workspace = useWorkspace();
  const { draft } = workspace;
  if (!draft) return null;
  const updateMarker = (id: string, field: string, value: string | boolean) =>
    workspace.updateDraft((current) => ({
      ...current,
      markers: current.markers.map((marker) =>
        marker.id === id ? { ...marker, [field]: value } : marker,
      ),
    }));
  const move = (index: number, direction: -1 | 1) =>
    workspace.updateDraft((current) => {
      const next = [...current.markers];
      const target = index + direction;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target]!, next[index]!];
      return { ...current, markers: next };
    });
  const remove = (id: string) =>
    workspace.updateDraft((current) => {
      const used = current.calendar.some((day) => day.markerId === id);
      if (used)
        return {
          ...current,
          markers: current.markers.map((marker) =>
            marker.id === id ? { ...marker, isActive: false } : marker,
          ),
        };
      return { ...current, markers: current.markers.filter((marker) => marker.id !== id) };
    });
  const add = () =>
    workspace.updateDraft((current) => {
      const existingCodes = new Set(current.markers.map((marker) => marker.code.toUpperCase()));
      let suffix = 1;
      let code = 'NEW';
      while (existingCodes.has(code)) code = `NEW${++suffix}`;
      return {
        ...current,
        markers: [
          ...current.markers,
          {
            id: createId('marker'),
            code,
            name: 'New marker',
            color: '#3157a4',
            description: '',
            isSchoolDay: true,
            isActive: true,
          },
        ],
      };
    });
  return (
    <div className={embedded ? 'embedded-editor markers-editor' : 'page'}>
      <PageHeader
        title="Day markers"
        level={embedded ? 2 : 1}
        description="Create any schedule code, set its meaning, then control whether it can be assigned to new dates."
        actions={
          <button className="button primary" type="button" onClick={add}>
            <Icon name="plus" /> Add marker
          </button>
        }
      />
      <div className="table-wrap">
        <table className="data-table editable marker-table">
          <thead>
            <tr>
              <th>Order</th>
              <th>Code</th>
              <th>Name and description</th>
              <th>Color</th>
              <th>School day</th>
              <th>Status</th>
              <th>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {draft.markers.map((marker, index) => (
              <tr key={marker.id} className={marker.isActive ? '' : 'archived-row'}>
                <td>
                  <div className="row-actions">
                    <IconButton
                      label="Move marker up"
                      disabled={index === 0}
                      onClick={() => move(index, -1)}
                    >
                      <Icon name="up" />
                    </IconButton>
                    <IconButton
                      label="Move marker down"
                      disabled={index === draft.markers.length - 1}
                      onClick={() => move(index, 1)}
                    >
                      <Icon name="down" />
                    </IconButton>
                  </div>
                </td>
                <td>
                  <Input
                    aria-label="Marker code"
                    value={marker.code}
                    maxLength={24}
                    onChange={(event) => updateMarker(marker.id, 'code', event.target.value)}
                  />
                </td>
                <td>
                  <Input
                    aria-label="Marker name"
                    value={marker.name}
                    onChange={(event) => updateMarker(marker.id, 'name', event.target.value)}
                  />
                  <Input
                    aria-label="Marker description"
                    className="sub-input"
                    value={marker.description ?? ''}
                    placeholder="Optional description"
                    onChange={(event) => updateMarker(marker.id, 'description', event.target.value)}
                  />
                </td>
                <td>
                  <div className="color-input">
                    <input
                      aria-label="Marker color picker"
                      type="color"
                      value={marker.color}
                      onChange={(event) => updateMarker(marker.id, 'color', event.target.value)}
                    />
                    <Input
                      aria-label="Marker color value"
                      value={marker.color}
                      onChange={(event) => updateMarker(marker.id, 'color', event.target.value)}
                    />
                  </div>
                </td>
                <td>
                  <label className="switch">
                    <input
                      type="checkbox"
                      checked={marker.isSchoolDay}
                      onChange={(event) =>
                        updateMarker(marker.id, 'isSchoolDay', event.target.checked)
                      }
                    />
                    <span />{' '}
                    <span className="sr-only">
                      {marker.isSchoolDay ? 'School day' : 'No school'}
                    </span>
                  </label>
                </td>
                <td>
                  <button
                    className="status-toggle"
                    type="button"
                    onClick={() => updateMarker(marker.id, 'isActive', !marker.isActive)}
                  >
                    <StatusDot tone={marker.isActive ? 'good' : 'neutral'}>
                      {marker.isActive ? 'Active' : 'Archived'}
                    </StatusDot>
                  </button>
                </td>
                <td>
                  <IconButton
                    label={
                      draft.calendar.some((day) => day.markerId === marker.id)
                        ? 'Archive marker because it is in use'
                        : 'Delete marker'
                    }
                    onClick={() => remove(marker.id)}
                  >
                    <Icon name="trash" />
                  </IconButton>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="table-note">
        Deleting a marker that is already referenced archives it instead, so historical schedules
        remain understandable.
      </p>
    </div>
  );
}
