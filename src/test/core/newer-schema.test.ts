import { describe, expect, it } from 'vitest';
import { deflateSync, strToU8 } from 'fflate';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import { NewerSchema, SCHEMA, isNewer } from '../../core/migrate';
import { sealBytes } from '../../core/crypto';
import { LOCKED_VERSION, SHARE_VERSION, packEstimate, packProject, unlockProject, unpackEstimate, unpackProject } from '../../core/share';

const b64 = (u: Uint8Array): string => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const zip = (o: unknown): Uint8Array<ArrayBuffer> => new Uint8Array(deflateSync(strToU8(JSON.stringify(o))));
const pack = (o: unknown): string => SHARE_VERSION + b64(zip(o));
const future = { schema: SCHEMA + 1, name: 'Будущее', cfg: {}, lines: [] };

describe('projects from a newer version of Ampli', () => {
  const p = newProject({ ...sample(), sample: false }, 'Сейчас');

  it('marks only schemas above the current one as newer', () => {
    expect(isNewer({ schema: SCHEMA })).toBe(false);
    expect(isNewer({})).toBe(false);
    expect(isNewer(null)).toBe(false);
    expect(isNewer({ schema: SCHEMA + 1 })).toBe(true);
  });

  it('puts the schema into project links and still opens current links', () => {
    expect(unpackProject(packProject(p))?.name).toBe('Сейчас');
    expect(unpackEstimate(packEstimate({ p, prices: {}, labor: {}, company: '', contacts: '', at: 1 }))?.p.name).toBe('Сейчас');
    expect(unpackProject(pack({ name: 'Старая ссылка', cfg: {}, lines: [] }))?.name).toBe('Старая ссылка');
    expect(unpackProject('v1.garbage')).toBeNull();
  });

  it('refuses newer project and estimate links instead of dropping unknown fields', () => {
    expect(() => unpackProject(pack(future))).toThrow(NewerSchema);
    expect(() => unpackEstimate(pack({ p: future, prices: {} }))).toThrow(NewerSchema);
  });

  it('refuses a newer project behind a password link', async () => {
    const link = LOCKED_VERSION + b64(await sealBytes(zip(future), 'пароль'));
    await expect(unlockProject(link, 'пароль')).rejects.toBeInstanceOf(NewerSchema);
  });
});
