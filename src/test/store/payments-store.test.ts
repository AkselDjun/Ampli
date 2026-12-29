import { expect, it } from 'vitest';
import type { Pay } from '../../core/payments';
import { addPayment, defaultPay, dropPart, dropPayment } from '../../core/payments';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import type { Action } from '../../store/reducer';
import { init, reducer } from '../../store/reducer';
import { teamCopy } from '../../core/teamwork';
import { packProject } from '../../core/share';
import { startOver } from '../../core/swaplines';
import { fullProject } from '../integration/full';

const start = (pay?: Pay) => {
  const one = { ...newProject({ ...sample(), sample: false }, 'Дом Анны'), ...(pay ? { pay } : {}) };
  const two = newProject({ ...sample(), sample: false }, 'Гараж');
  return init({ list: [one, two], cur: one.id });
};
const run = (list: Action[], s = start()) => list.reduce(reducer, s);

it('хранит график с проектом и убирает пустой', () => {
  const pay = defaultPay();
  const s = run([{ t: 'pay', pay }]);
  expect(s.list[0].pay).toEqual(pay);
  expect('pay' in run([{ t: 'pay', pay: { plan: [], got: [] } }], s).list[0]).toBe(false);
});

it('возвращает удалённый платёж в свой проект, даже если открыт другой', () => {
  const pay = addPayment(defaultPay(), { at: '2026-12-29', sum: 300 }, 1000);
  let s = start(pay);
  const id = s.cur;
  s = run([{ t: 'payDel', pay: dropPayment(pay, pay.got[0].id, 1000) }], s);
  expect(s.list[0].pay?.got).toEqual([]);
  s = run([{ t: 'openProject', id: s.list[1].id }, { t: 'bringBack' }], s);
  expect(s.list.find(p => p.id === id)?.pay).toEqual(pay);
  expect(s.list[1].pay).toBeUndefined();
});

it('возвращает удалённую часть на место', () => {
  const pay = defaultPay();
  const s = run([{ t: 'payDel', pay: dropPart(pay, pay.plan[1].id, 1000) }, { t: 'bringBack' }], start(pay));
  expect(s.list[0].pay?.plan).toEqual(pay.plan);
});

it('не отдаёт оплату бригаде, в ссылку на проект и в копию', () => {
  const p = fullProject();
  expect(p.pay?.got).toHaveLength(1);
  expect(teamCopy(p)).not.toHaveProperty('pay');
  expect(packProject(p)).toBe(packProject({ ...p, pay: undefined }));
  const s = run([{ t: 'dupProject', id: p.id }], init({ list: [p], cur: p.id }));
  expect(s.list).toHaveLength(2);
  expect(s.list.find(x => x.id !== p.id)?.pay).toBeUndefined();
});

it('при «Начать с нуля» оставляет полученное и убирает график', () => {
  const p = fullProject();
  const q = startOver(p, { cfg: p.cfg, lines: [] });
  expect(q.pay).toEqual({ plan: [], got: p.pay?.got });
});
