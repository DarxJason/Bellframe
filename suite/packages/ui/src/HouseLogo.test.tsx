import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { HouseLogo } from './HouseLogo';

afterEach(cleanup);

describe('HouseLogo', () => {
  it.each([
    ['azure', 'Azure', 'Blue'],
    ['amber', 'Amber', 'Gold'],
    ['jade', 'Jade', 'Green'],
    ['ruby', 'Ruby', 'Red'],
    ['rose', 'Rose', 'Pink'],
    ['indigo', 'Indigo', 'Purple'],
  ] as const)('maps %s to its sample logo', (houseKey, name, animal) => {
    render(<HouseLogo houseKey={houseKey} />);
    expect(screen.getByRole('img', { name: `${name} house logo` }).getAttribute('src')).toContain(
      `${animal}.png`,
    );
  });

  it('keeps an accessible house mark if the image cannot load', () => {
    render(<HouseLogo houseKey="azure" />);
    fireEvent.error(screen.getByRole('img', { name: 'Azure house logo' }));
    expect(screen.getByRole('img', { name: 'Azure house logo' }).textContent).toBe('A');
  });
});
