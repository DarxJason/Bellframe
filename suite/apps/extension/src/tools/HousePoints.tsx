import { getHouseStandings, type SchoolQuickLink } from '@bellframe/core';
import { HouseLogo } from '@bellframe/ui/house-logo';
import { Trophy } from 'lucide-react';
import type { CSSProperties } from 'react';

export function HousePoints({ links }: { links: readonly SchoolQuickLink[] }) {
  const standings = getHouseStandings(links);

  return (
    <section className="tool-panel house-points-panel" aria-labelledby="house-points-heading">
      <div className="house-points-heading">
        <div>
          <h2 id="house-points-heading">House points</h2>
          <p>Current standings</p>
        </div>
        <Trophy aria-hidden="true" />
      </div>
      <ol className="house-standings">
        {standings.map((house) => (
          <li key={house.key} style={{ '--house-color': house.color } as CSSProperties}>
            <span className="house-rank" aria-label={`Rank ${house.rank}`}>
              {house.rank}
            </span>
            <span className="house-mark" aria-hidden="true">
              <HouseLogo houseKey={house.key} />
            </span>
            <span className="house-name">{house.name}</span>
            <strong className="house-score">
              {house.points.toLocaleString()} <span>pts</span>
            </strong>
          </li>
        ))}
      </ol>
    </section>
  );
}
