import { afterEach, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { calcAll } from '../../core/calc';
import { emptyProfile } from '../../core/profile';
import { normProject } from '../../core/project';
import type { Project } from '../../core/types';
import { LibContext } from '../../store/LibContext';
import { emptyLib } from '../../store/lib';
import { PrintDoc } from '../../ui/PrintDoc';
import { sampleProject } from '../demo';

const NAME = 'Токарев Илья Петрович';
const project = normProject({ ...sampleProject(), sample: false, author: '' }, true) as Project;
const print = (mode: Parameters<typeof PrintDoc>[0]['mode']) => {
  const lib = { ...emptyLib(), brand: { ...emptyProfile(), kind: 'ip' as const, name: NAME } };
  render(<LibContext.Provider value={{ lib, dispatch: () => undefined }}><PrintDoc p={project} a={calcAll(project.lines, project.cfg, project)} mode={mode} /></LibContext.Provider>);
};

afterEach(cleanup);

it('акт скрытых работ называет представителя исполнителя один раз', () => {
  print('hidden');
  const line = [...document.querySelectorAll('.printdoc *')].filter(x => x.textContent?.includes('представителя исполнителя')).slice(-1)[0]?.closest('div,p')?.textContent ?? '';
  expect(line.split(NAME)).toHaveLength(2);
});

it('штамп листа А3 называет разработчика из «Моих данных», если проект создан раньше', () => {
  print('a3');
  const cells = [...document.querySelectorAll('.a3doc svg text')].map(x => x.textContent ?? '');
  expect(cells).toContain('Разраб.');
  expect(cells[cells.indexOf('Разраб.') + 1]).toMatch(/Токарев/);
});
