import { describe, expect, it } from 'vitest';
import { checkReply, codeProof, newSignCode, readCode, showCode, signReply } from '../../core/signcode';
import { packApproval, packOrderReply, unpackApproval, unpackOrderReply } from '../../core/links';
import { newLive } from '../../core/live';
import { newProject, normProject } from '../../core/project';
import { packEstimate, packProject, unpackEstimate } from '../../core/share';
import { sample } from '../../core/templates';

const yes = { ref: 'p1', name: 'Дом', tier: 'base' as const, drop: [], total: 100, at: 1765000000000 };

describe('код для согласования', () => {
  it('шесть случайных цифр, новый код не повторяет прежний', () => {
    const all = Array.from({ length: 200 }, () => newSignCode());
    all.forEach(c => expect(c).toMatch(/^\d{6}$/));
    expect(new Set(all).size).toBeGreaterThan(190);
    expect(newSignCode('123456')).not.toBe('123456');
  });

  it('читается с пробелами и дефисом, лишнее не принимается', () => {
    expect(readCode(showCode('048213'))).toBe('048213');
    expect(readCode(' 048-213 ')).toBe('048213');
    for (const x of ['', '12345', '1234567', '12a456', '１２３４５６']) expect(readCode(x)).toBeNull();
  });

  it('отпечаток для сервера зависит от кода, номера и ключа ссылки', async () => {
    const l = newLive();
    const p = await codeProof(l, '048213');
    expect(p).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(await codeProof(l, '048213')).toBe(p);
    expect(await codeProof(l, '048214')).not.toBe(p);
    expect(await codeProof({ ...l, key: newLive().key }, '048213')).not.toBe(p);
    expect(await codeProof({ ...l, id: newLive().id }, '048213')).not.toBe(p);
  });

  it('согласование ссылкой подтверждается только своим кодом и без подмены', async () => {
    const text = await signReply('p1', '048213', packApproval(yes));
    expect(unpackApproval(text)).toEqual(yes);
    expect(await checkReply('p1', '048213', text)).toBe('ok');
    expect(await checkReply('p1', '048214', text)).toBe('bad');
    expect(await checkReply('p2', '048213', text)).toBe('bad');
    expect(await checkReply('p1', '048213', packApproval({ ...yes, total: 1 }) + '.' + text.split('.')[1])).toBe('bad');
    expect(await checkReply('p1', '048213', packApproval(yes))).toBe('none');
    const order = { ref: 'p1', name: 'Дом', n: 2, total: 5, base: null, at: 1765000000000 };
    expect(unpackOrderReply(await signReply('p1', '048213', packOrderReply(order)))).toEqual(order);
    expect(unpackApproval(text + '.x')).toBeNull();
  });

  it('хранится в проекте и не уходит ни в одну ссылку', () => {
    const p = { ...newProject(sample(), 'Дом'), signCode: '048213' };
    expect(normProject(p, true)?.signCode).toBe('048213');
    expect(normProject({ ...p, signCode: '12' }, true)?.signCode).toBeUndefined();
    expect(normProject(p)?.signCode).toBeUndefined();
    expect(packProject(p)).toBe(packProject({ ...p, signCode: undefined }));
    const e = { p, prices: {}, labor: {}, company: '', contacts: '', at: 1, ref: 'p1' };
    expect(packEstimate({ ...e, code: true })).toBe(packEstimate({ ...e, p: { ...p, signCode: undefined }, code: true }));
    expect(unpackEstimate(packEstimate({ ...e, code: true }))?.code).toBe(true);
    expect(unpackEstimate(packEstimate(e))?.code).toBeUndefined();
  });
});
