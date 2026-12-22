import { useState } from 'react';
import { HOUSE_DEFINITIONS, type HouseKey } from '@bellframe/core';

const logos: Record<HouseKey, string> = {
  azure: new URL('./assets/houses/Blue.png', import.meta.url).href,
  amber: new URL('./assets/houses/Gold.png', import.meta.url).href,
  jade: new URL('./assets/houses/Green.png', import.meta.url).href,
  ruby: new URL('./assets/houses/Red.png', import.meta.url).href,
  rose: new URL('./assets/houses/Pink.png', import.meta.url).href,
  indigo: new URL('./assets/houses/Purple.png', import.meta.url).href,
};

export interface HouseLogoProps {
  houseKey: HouseKey;
  name?: string;
  className?: string;
}

export function HouseLogo({ houseKey, name, className }: HouseLogoProps) {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const source = logos[houseKey];
  const label = name ?? HOUSE_DEFINITIONS.find((house) => house.key === houseKey)!.name;
  if (failedSource === source)
    return (
      <span className={className} role="img" aria-label={`${label} house logo`}>
        {label.slice(0, 1)}
      </span>
    );
  return (
    <img
      className={className}
      src={source}
      alt={`${label} house logo`}
      style={{ display: 'block', width: '100%', height: '100%', objectFit: 'contain' }}
      onError={() => setFailedSource(source)}
    />
  );
}
