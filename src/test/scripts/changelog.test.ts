import { describe, expect, it } from 'vitest';
import { addRelease, isDependency, parseMerges, releaseLines, splitUnreleased } from '../../../scripts/changelog.mjs';

const log = (...rows: [string, string][]) => rows.map(([s, b]) => `${s}\x1f${b}\x1e`).join('\n');

describe('release changelog', () => {
  it('reads PR number, branch and body title from merge commits', () => {
    const merges = parseMerges(log(
      ['Merge pull request #123 from AkselDjun/feature/remove-group-multiselect', ''],
      ['Merge pull request #119 from AkselDjun/fix/remove-header-search', 'Убрана кнопка «Найти» из шапки\n'],
      ['Merge branch main', 'x']
    ));
    expect(merges).toEqual([
      { no: '123', branch: 'feature/remove-group-multiselect', title: '' },
      { no: '119', branch: 'fix/remove-header-search', title: 'Убрана кнопка «Найти» из шапки' }
    ]);
  });

  it('never puts a branch name into the changelog', () => {
    const lines = releaseLines([
      { no: '122', branch: 'claude/project-thread-4dj6zf', title: 'Меню поверх вкладок' },
      { no: '113', branch: 'feature/app-lock-to-main', title: '' }
    ]);
    expect(lines).toEqual(['- Меню поверх вкладок (#122)', '- Изменения из PR #113 (#113)']);
    expect(lines.join('\n')).not.toMatch(/claude\/|feature\//);
  });

  it('folds dependency updates into one line', () => {
    const merges = [
      { no: '131', branch: 'fix/ui-polish-after-redesign', title: 'Исправить баги вёрстки' },
      { no: '130', branch: 'dependabot/npm_and_yarn/cross-spawn-7.1.2', title: 'Bump cross-spawn from 7.0.6 to 7.1.2' },
      { no: '129', branch: 'dependabot/github_actions/actions/cache-6', title: '' },
      { no: '128', branch: 'other', title: 'Bump @axe-core/playwright from 4.14.0 to 4.14.1' }
    ];
    expect(merges.map(isDependency)).toEqual([false, true, true, true]);
    expect(releaseLines(merges)).toEqual(['- Исправить баги вёрстки (#131)', '- Обновлены зависимости (#130, #129, #128)']);
  });

  it('writes a placeholder when nothing was merged', () => {
    expect(releaseLines([])).toEqual(['- Мелкие исправления']);
  });

  it('moves the unreleased section into the new release without duplicates', () => {
    const old = '# Журнал изменений\n\n## Не выпущено\n\n- Ручная запись\n- Исправить баги вёрстки (#131)\n\n## 0.4.0 (2026-11-30)\n\n- Старое (#1)\n';
    const { lines, rest } = splitUnreleased(old);
    expect(lines).toEqual(['- Ручная запись', '- Исправить баги вёрстки (#131)']);
    expect(rest).toBe('## 0.4.0 (2026-11-30)\n\n- Старое (#1)\n');
    const next = releaseLines([{ no: '131', branch: 'fix/x', title: 'Исправить баги вёрстки' }], lines);
    expect(next).toEqual(['- Исправить баги вёрстки (#131)', '- Ручная запись']);
    expect(addRelease(old, '0.4.1', '2026-12-07', next)).toBe(
      '# Журнал изменений\n\n## 0.4.1 (2026-12-07)\n\n- Исправить баги вёрстки (#131)\n- Ручная запись\n\n## 0.4.0 (2026-11-30)\n\n- Старое (#1)\n'
    );
  });

  it('keeps the history when there is no unreleased section', () => {
    const old = '# Журнал изменений\n\n## 0.4.0 (2026-11-30)\n\n- Старое (#1)\n';
    expect(splitUnreleased(old).lines).toEqual([]);
    expect(addRelease(old, '0.4.1', '2026-12-07', ['- Новое (#2)'])).toBe('# Журнал изменений\n\n## 0.4.1 (2026-12-07)\n\n- Новое (#2)\n\n## 0.4.0 (2026-11-30)\n\n- Старое (#1)\n');
  });
});
