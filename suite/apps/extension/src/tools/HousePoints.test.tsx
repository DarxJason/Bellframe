import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { HOUSE_DEFINITIONS } from '@bellframe/core';

import { HousePoints } from './HousePoints';

describe('HousePoints', () => {
  it('renders a named logo for every house in the standings', () => {
    const { container } = render(<HousePoints links={[]} />);
    const logos = container.querySelectorAll('.house-mark img');

    expect(logos).toHaveLength(HOUSE_DEFINITIONS.length);
    expect(Array.from(logos, (logo) => logo.getAttribute('alt'))).toEqual(
      HOUSE_DEFINITIONS.map((house) => `${house.name} house logo`),
    );
  });
});
