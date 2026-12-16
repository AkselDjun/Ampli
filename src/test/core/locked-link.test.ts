import { describe, expect, it } from 'vitest';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import { LOCKED_VERSION, SHARE_PREFIX, isLockedLink, packProject, readShareHash, unlockProject, unpackProject } from '../../core/share';
import { WrongPassword } from '../../core/crypto';
import { lockProject } from '../sealed';

const project = () => ({ ...newProject({ ...sample(), sample: false }, 'Квартира Петрова'), client: 'Петров П. П.', address: 'Брест, ул. Гоголя, 7' });

describe('old project links protected with a password', () => {
  it('still opens with the password', async () => {
    const p = project();
    const data = await lockProject(p, 'щиток');
    expect(data.startsWith(LOCKED_VERSION)).toBe(true);
    expect(isLockedLink(data)).toBe(true);
    expect(isLockedLink(packProject(p))).toBe(false);
    expect(unpackProject(data)).toBeNull();
    const back = await unlockProject(data, 'щиток');
    expect(back?.name).toBe(p.name);
    expect(back?.address).toBe(p.address);
    expect(back?.lines.length).toBe(p.lines.length);
  });

  it('reads an old project link from the address', async () => {
    const data = await lockProject(project(), 'p');
    expect(readShareHash(SHARE_PREFIX + data)).not.toBeNull();
  });

  it('rejects a wrong password', async () => {
    const data = await lockProject(project(), 'right');
    await expect(unlockProject(data, 'wrong')).rejects.toBeInstanceOf(WrongPassword);
  });

  it('returns nothing for cut, damaged or foreign data', async () => {
    const data = await lockProject(project(), 'p');
    expect(await unlockProject(data.slice(0, 20), 'p')).toBeNull();
    expect(await unlockProject(LOCKED_VERSION + '***', 'p')).toBeNull();
    expect(await unlockProject(packProject(project()), 'p')).toBeNull();
    expect(await unlockProject(LOCKED_VERSION + 'A'.repeat(1_000_001), 'p')).toBeNull();
  });
});
