import { describe, expect, it } from 'vitest';
import { isNameAllowed } from './name-filter';

describe('isNameAllowed', () => {
  it.each(['Alex', 'Cassie', 'Dickson', 'Sexton', 'María', "O'Brien", 'Pedro'])(
    'allows %s',
    (name) => expect(isNameAllowed(name)).toBe(true),
  );
  it.each([
    'fuck',
    'F u c k',
    'fvck'.replace('v', 'u'),
    'sh!t',
    'b1tch',
    'fuuuuck',
    'a$$',
    'Big Dick',
    'n.i.g.g.a',
  ])('blocks %s', (name) => expect(isNameAllowed(name)).toBe(false));
});
