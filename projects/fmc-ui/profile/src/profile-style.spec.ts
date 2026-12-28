/// <reference types="node" />
import { readFileSync } from 'node:fs';

// The style does not run in jsdom: the sheet is checked, without its comments
const css = readFileSync('projects/fmc-ui/styles/profile.css', 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  '',
);

describe('profile.css', () => {
  it('never shows a card that has the `hidden` attribute', () => {
    const cards = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(
      (rule) => /\.fmc-profile-card(?![\w-])/.test(rule[1]) && /display:/.test(rule[2]),
    );

    expect(cards.map((rule) => rule[1].trim())).toEqual([
      ':where(.fmc-profile-card:not([hidden]))',
    ]);
  });
});
