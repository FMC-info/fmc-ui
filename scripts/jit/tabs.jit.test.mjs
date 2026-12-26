import '@angular/compiler';
import { Component } from '@angular/core';
import { getTestBed, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { FmcTab, FmcTabGroup } from '@fmc/ui/tabs';
import { beforeAll, describe, expect, it } from 'vitest';

// jsdom has no layout, the tabs only ask for these
beforeAll(() => {
  HTMLElement.prototype.scrollTo ??= () => undefined;
  getTestBed().initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
});

// A page of a site: no decorator syntax in a plain module, the decorator is called
const Host = Component({
  selector: 'jit-host',
  imports: [FmcTabGroup, FmcTab],
  template: `
    <fmc-tab-group label="Sections">
      <fmc-tab label="General"><p>general content</p></fmc-tab>
      @if (true) {
        <fmc-tab label="Email"><p>email content</p></fmc-tab>
      }
    </fmc-tab-group>
  `,
})(class {});

describe('@fmc/ui/tabs, built package under JIT', () => {
  it('shows a button for each tab and opens the clicked one', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const root = fixture.nativeElement;
    const buttons = [...root.querySelectorAll('[role="tab"]')];
    const panels = () => [...root.querySelectorAll('[role="tabpanel"]')];

    expect(buttons.map((b) => b.textContent.trim())).toEqual(['General', 'Email']);
    expect(panels().map((p) => p.hidden)).toEqual([false, true]);

    buttons[1].click();
    await fixture.whenStable();

    expect(panels().map((p) => p.hidden)).toEqual([true, false]);
    expect(panels()[1].textContent).toContain('email content');
    expect(buttons[1].getAttribute('aria-controls')).toBe(panels()[1].id);
  });
});
