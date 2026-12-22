import {
  HOUSE_DEFINITIONS,
  getHouseStandings,
  houseKeyForLink,
  housePointUrl,
  type HouseKey,
} from '@bellframe/core';
import { HouseLogo } from '@bellframe/ui';
import type { CSSProperties } from 'react';
import { PageHeader } from '../components/PageHeader';
import { Input } from '../components/Form';
import { createId } from '../domain/model';
import { useWorkspace } from '../workspace/WorkspaceContext';

const clampPoints = (value: number): number =>
  Math.min(1_000_000, Math.max(0, Math.round(Number.isFinite(value) ? value : 0)));

export function HousePointsPage() {
  const workspace = useWorkspace();
  const { draft } = workspace;
  if (!draft) return null;

  const standings = getHouseStandings(draft.quickLinks);
  const updatePoints = (key: HouseKey, points: number) =>
    workspace.updateDraft((current) => {
      const existing = new Map(
        current.quickLinks.flatMap((link) => {
          const houseKey = houseKeyForLink(link);
          return houseKey ? [[houseKey, link] as const] : [];
        }),
      );
      const currentPoints = new Map(
        getHouseStandings(current.quickLinks).map((house) => [house.key, house.points]),
      );
      currentPoints.set(key, clampPoints(points));

      return {
        ...current,
        // Keep the established publication transport compatible while replacing
        // the former quick-link content with the six fixed house score records.
        quickLinks: HOUSE_DEFINITIONS.map((house) => ({
          id: existing.get(house.key)?.id ?? createId('house'),
          label: house.name,
          url: housePointUrl(house.key),
          icon: `house:${house.key}`,
          sortOrder: currentPoints.get(house.key) ?? 0,
          isEnabled: true,
        })),
      };
    });

  return (
    <div className="page">
      <PageHeader
        title="House points"
        description="Adjust each house score. Standings automatically reorder from highest to lowest in the extension."
      />
      <div className="house-points-editor" aria-label="House point standings">
        {standings.map((house) => (
          <section
            className="house-points-row"
            key={house.key}
            style={{ '--house-color': house.color } as CSSProperties}
          >
            <span className="house-editor-rank" aria-label={`Rank ${house.rank}`}>
              {house.rank}
            </span>
            <span className="house-editor-mark">
              <HouseLogo
                houseKey={house.key}
                name={house.name}
                className="house-editor-mark-logo"
              />
            </span>
            <div className="house-editor-name">
              <strong>{house.name}</strong>
              <span>House</span>
            </div>
            <div className="house-score-control">
              <button
                type="button"
                aria-label={`Subtract one point from ${house.name}`}
                onClick={() => updatePoints(house.key, house.points - 1)}
              >
                −
              </button>
              <label>
                <span className="sr-only">{house.name} points</span>
                <Input
                  type="number"
                  min={0}
                  max={1_000_000}
                  step={1}
                  value={house.points}
                  aria-label={`${house.name} points`}
                  onChange={(event) => updatePoints(house.key, event.currentTarget.valueAsNumber)}
                />
              </label>
              <button
                type="button"
                aria-label={`Add one point to ${house.name}`}
                onClick={() => updatePoints(house.key, house.points + 1)}
              >
                +
              </button>
              <span>points</span>
            </div>
          </section>
        ))}
      </div>
      <p className="table-note">Scores are saved with the draft and go live when you publish.</p>
    </div>
  );
}
