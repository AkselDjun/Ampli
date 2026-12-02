export const HEAD = '# Журнал изменений\n\n';
export const UNRELEASED = '## Не выпущено';

export function parseMerges(log) {
  return log
    .split('\x1e')
    .map(x => x.trim())
    .filter(Boolean)
    .map(x => {
      const [subject, body = ''] = x.split('\x1f');
      const no = (subject.match(/#(\d+)/) ?? [])[1];
      const branch = (subject.match(/ from [^/\s]+\/(\S+)$/) ?? [])[1] ?? '';
      const title = body.split('\n').map(s => s.trim()).find(Boolean) ?? '';
      return { no, branch, title };
    })
    .filter(x => x.no);
}

export const isDependency = x => x.branch.startsWith('dependabot/') || /^Bump /.test(x.title);

export function releaseLines(merges, unreleased = []) {
  const deps = merges.filter(isDependency);
  const own = merges.filter(x => !isDependency(x));
  const nos = new Set(merges.map(x => `(#${x.no})`));
  const lines = own.map(x => `- ${x.title || `Изменения из PR #${x.no}`} (#${x.no})`);
  lines.push(...unreleased.filter(l => ![...nos].some(n => l.endsWith(n))));
  if (deps.length) lines.push(`- Обновлены зависимости (${deps.map(x => `#${x.no}`).join(', ')})`);
  if (!lines.length) lines.push('- Мелкие исправления');
  return lines;
}

export function splitUnreleased(changelog) {
  const text = changelog.startsWith(HEAD) ? changelog.slice(HEAD.length) : changelog;
  if (!text.startsWith(UNRELEASED)) return { lines: [], rest: text };
  const end = text.indexOf('\n## ', UNRELEASED.length);
  const block = end < 0 ? text : text.slice(0, end + 1);
  const rest = end < 0 ? '' : text.slice(end + 1);
  const lines = block.split('\n').slice(1).map(s => s.trimEnd()).filter(s => s.startsWith('- '));
  return { lines, rest };
}

export function addRelease(changelog, version, date, lines) {
  const { rest } = splitUnreleased(changelog);
  return `${HEAD}## ${version} (${date})\n\n${lines.join('\n')}\n\n${rest}`;
}
