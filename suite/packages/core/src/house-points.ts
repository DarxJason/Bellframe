import type { SchoolQuickLink } from './contracts';

export const HOUSE_DEFINITIONS = [
  { key: 'indigo', name: 'Indigo', color: '#7c3aed' },
  { key: 'azure', name: 'Azure', color: '#2563eb' },
  { key: 'rose', name: 'Rose', color: '#db2777' },
  { key: 'amber', name: 'Amber', color: '#d97706' },
  { key: 'jade', name: 'Jade', color: '#059669' },
  { key: 'ruby', name: 'Ruby', color: '#dc2626' },
] as const;

export type HouseKey = (typeof HOUSE_DEFINITIONS)[number]['key'];
export type HouseStanding = (typeof HOUSE_DEFINITIONS)[number] & {
  points: number;
  rank: number;
};

const normalizedName = (value: string): string => value.toLowerCase().replace(/[^a-z0-9]/g, '');

export const houseKeyForLink = (link: Pick<SchoolQuickLink, 'label' | 'icon'>): HouseKey | null => {
  const iconKey = link.icon?.startsWith('house:') ? link.icon.slice('house:'.length) : '';
  const definition = HOUSE_DEFINITIONS.find(
    (house) => house.key === iconKey || normalizedName(house.name) === normalizedName(link.label),
  );
  return definition?.key ?? null;
};

export const getHouseStandings = (links: readonly SchoolQuickLink[]): HouseStanding[] => {
  const pointsByHouse = new Map<HouseKey, number>();
  for (const link of links) {
    const key = houseKeyForLink(link);
    if (key && !pointsByHouse.has(key)) {
      pointsByHouse.set(key, Math.max(0, Math.round(link.sortOrder)));
    }
  }

  return HOUSE_DEFINITIONS.map((house, definitionOrder) => ({
    ...house,
    definitionOrder,
    points: pointsByHouse.get(house.key) ?? 0,
  }))
    .sort(
      (left, right) => right.points - left.points || left.definitionOrder - right.definitionOrder,
    )
    .map(
      (house, index) =>
        ({
          key: house.key,
          name: house.name,
          color: house.color,
          points: house.points,
          rank: index + 1,
        }) as HouseStanding,
    );
};

export const housePointUrl = (key: HouseKey): string =>
  `https://www.school.example/house-points/${key}`;
