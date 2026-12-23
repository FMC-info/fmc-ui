import { registerLocaleData } from '@angular/common';
import localeIt from '@angular/common/locales/it';
import { LOCALE_ID } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FmcRecordStamp, fmcStampKeys } from './record-stamp';

registerLocaleData(localeIt);

// Local times, without a zone: the same on every machine
const CREATED = '2026-03-05T10:30:00';
const UPDATED = '2026-12-09T14:05:00';

describe('FmcRecordStamp', () => {
  let fixture: ComponentFixture<FmcRecordStamp>;
  let el: HTMLElement;

  const show = async (record: object | null) => {
    fixture.componentRef.setInput('record', record);
    await fixture.whenStable();
    return Array.from(el.querySelectorAll('p')).map((p) => p.textContent!.trim());
  };

  const create = async (locale: string) => {
    TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: locale }] });
    fixture = TestBed.createComponent(FmcRecordStamp);
    el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  };

  describe('in Italian', () => {
    beforeEach(() => create('it'));

    it('writes who and when, in the format of the date fields', async () => {
      const lines = await show({
        created_by: 'anna',
        created_at: CREATED,
        updated_by: 'bruno',
        updated_at: UPDATED,
      });
      expect(lines).toEqual([
        'Created by anna on 05/03/2026 10:30',
        'Updated by bruno on 09/12/2026 14:05',
      ]);
    });

    it('is nothing without a record or without these fields', async () => {
      for (const record of [null, {}, { id: 1, name: 'x' }]) {
        expect(await show(record)).toEqual([]);
        expect(el.classList).toContain('fmc-record-stamp-empty');
      }
    });

    it('prefers the «_name» fields, and never shows an id or an object', async () => {
      expect(
        await show({ created_by: 3, created_by_name: 'Anna Rossi', created_at: CREATED }),
      ).toEqual(['Created by Anna Rossi on 05/03/2026 10:30']);
      expect(await show({ created_by: 3, created_at: CREATED })).toEqual([
        'Created on 05/03/2026 10:30',
      ]);
      expect(await show({ created_by: { username: 'anna' }, created_at: CREATED })).toEqual([
        'Created on 05/03/2026 10:30',
      ]);
      expect(await show({ updated_by: 3 })).toEqual([]);
    });

    it('writes who alone without a date, and a day without a time as a day', async () => {
      expect(await show({ created_by: 'anna' })).toEqual(['Created by anna']);
      expect(await show({ updated_at: '2026-12-09' })).toEqual(['Updated on 09/12/2026']);
    });

    it.each(['', 'yesterday', '2026-02-31T10:00:00', '2026-13-01', '2026-12-09T25:00:00', 5, null])(
      'shows no date for %j',
      async (value) => {
        expect(await show({ created_at: value })).toEqual([]);
        expect(await show({ created_by: 'anna', created_at: value })).toEqual(['Created by anna']);
      },
    );

    it('leaves out an update that says nothing more than the creation', async () => {
      const created = { created_by: 'anna', created_at: CREATED };
      const lines = async (more: object) => (await show({ ...created, ...more })).length;
      // Django writes the two instants of a new record a few microseconds apart
      expect(await lines({ updated_by: 'anna', updated_at: '2026-03-05T10:30:00.900' })).toBe(1);
      expect(await lines({ updated_by: 'anna', updated_at: '2026-03-05T10:30:01' })).toBe(2);
      expect(await lines({ updated_by: 'bruno', updated_at: CREATED })).toBe(2);
      expect(await lines({ updated_at: CREATED })).toBe(1);
      expect(await lines({ updated_by: 'anna' })).toBe(1);
    });
  });

  it('follows the order of the language', async () => {
    await create('en-US');
    expect(await show({ created_at: CREATED })).toEqual(['Created on 03/05/2026 10:30']);
  });

  it('tells which keys of the record it has used, for who lists the others', () => {
    expect(fmcStampKeys({ created_by: 'anna', created_at: CREATED, updated_by: 7 })).toEqual([
      'created_by',
      'created_by_name',
      'created_at',
    ]);
    expect(fmcStampKeys({ updated_by_name: 'x', updated_at: 'nonsense' })).toEqual([
      'updated_by',
      'updated_by_name',
    ]);
    expect(fmcStampKeys(null)).toEqual([]);
  });
});
