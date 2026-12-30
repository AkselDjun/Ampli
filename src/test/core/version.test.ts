import { describe, expect, it } from 'vitest';
import pkg from '../../../package.json';
import { APP_VERSION, NORMS_EDITION, normsEdition, stamp } from '../../core/version';
import { normProject } from '../../core/project';
import { assumptions } from '../../core/assumptions';
import { cfgN } from '../../core/calc';
import { RHO, RHO_HOT_K, SN_CH2_DATE } from '../../core/norms';
import { sampleProject } from '../demo';

describe('version stamp', () => {
  it('takes the app version from package.json', () => {
    expect(APP_VERSION).toBe(pkg.version);
  });

  it('names the app version, the norms edition and the date', () => {
    const s = stamp('05.11.2026');
    expect(s).toContain('Ampli ' + pkg.version);
    expect(s).toContain(NORMS_EDITION);
    expect(s).toContain('ТКП 339-2022');
    expect(s.endsWith('05.11.2026')).toBe(true);
  });

  it('a saved file with version fields still opens', () => {
    const p = sampleProject();
    const back = normProject(JSON.parse(JSON.stringify({ app: 'ampli', version: 1, appVersion: APP_VERSION, norms: NORMS_EDITION, ...p })));
    expect(back?.lines.length).toBe(p.lines.length);
  });
  it('records checked constants and distinguishes the heating margin from a norm', () => {
    expect(RHO).toBe(0.0225);
    expect(RHO_HOT_K).toBe(1.5);
    expect(SN_CH2_DATE).toBe('07.12.2026');
    const rows = assumptions(cfgN(sampleProject().cfg));
    expect(rows.find(x => x.name === 'Удельное сопротивление меди')).toMatchObject({ basis: 'calc' });
    expect(rows.find(x => x.name === 'Сопротивление петли жил')).toMatchObject({ basis: 'practice' });
    expect(normsEdition(Date.UTC(2026, 11, 6, 12))).toContain('изм. № 2 с 07.12.2026');
    expect(normsEdition(Date.UTC(2026, 11, 7, 12))).toContain('СН 4.04.01-2019 с изм. № 1 и № 2');
    expect(normsEdition(Date.UTC(2026, 11, 7, 12))).not.toContain('с 07.12.2026');
    expect(NORMS_EDITION).toBe(normsEdition());
  });
});
