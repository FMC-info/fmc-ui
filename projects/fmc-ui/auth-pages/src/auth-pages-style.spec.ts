/// <reference types="node" />
import { readFileSync } from 'node:fs';

// The style does not run in jsdom: the sheet is checked, without its comments
const css = readFileSync('projects/fmc-ui/styles/auth-pages.css', 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  '',
);
const body = (selector: string) =>
  [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .find((rule) => rule[1].trim() === selector)?.[2]
    .replace(/\s+/g, ' ')
    .trim();

describe('auth-pages.css', () => {
  it('stacks the actions inside the card, with no bar of its own', () => {
    const stack = body(':where(.fmc-auth-stack)');
    expect(stack).toContain('flex-direction: column');
    for (const bar of ['position', 'background', 'border', 'order', 'reverse']) {
      expect(stack, bar).not.toContain(bar);
    }
  });

  it('gives every stacked button the width of the card and the height of the other submits', () => {
    const button = body(':where(.fmc-auth-stack > .btn)');
    expect(button).toContain('width: 100%');
    // 3rem: over the 44 px of X01 also on touch
    expect(button).toContain('--size: calc(var(--size-field, 0.25rem) * 12)');
  });

  it('writes «Sign out» as the link of the other pages, with the colour of the theme', () => {
    const text = body(':where(.fmc-auth-stack > .btn-ghost)');
    expect(text).toContain('--btn-bg: transparent');
    expect(text).toContain('color: var(--color-primary)');
    expect(text).toContain('text-decoration: underline');
  });

  it('fades «Sign out» while it is off: its colour would still say it can be pressed', () => {
    expect(body(':where(.fmc-auth-stack > .btn-ghost:disabled)')).toBe('opacity: 0.5;');
  });
});
