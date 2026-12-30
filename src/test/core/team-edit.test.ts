import { describe, expect, it } from 'vitest';
import type { Project } from '../../core/types';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import { SAY_TEXT_MAX, TASKS_MAX, TASK_TEXT_MAX } from '../../core/team';
import { answerSay, backTask, closeCrew, delTask, inviteText, putNote, putTask, putWho, tickTask } from '../../core/teamedit';
import { teamCopy, tasksOf } from '../../core/teamwork';
import { readTeamHash, teamUrl } from '../../core/links';

const project = (): Project => newProject(sample(), 'Лесная, 12');
const ID = 'AbCdEfGhIjKlMnOpQrStUv';

describe('Правка бригады объекта', () => {
  it('открывает и закрывает объект человеку, не теряя задачи и имена', () => {
    const p = putWho(project(), 'petr', 'Пётр', true);
    expect(p.team).toEqual({ who: ['petr'], names: { petr: 'Пётр' } });
    expect(putWho(p, 'petr', 'Пётр', true)).toBe(p);
    const q = putWho(putTask(p, { id: 'a', text: 'Собрать щиток' }), 'petr', 'Пётр', false);
    expect(q.team?.who).toEqual([]);
    expect(q.team?.names).toEqual({ petr: 'Пётр' });
    expect(q.team?.tasks).toHaveLength(1);
  });

  it('закрывает объект сразу для всех, задачи остаются', () => {
    const p = putTask(putWho(putWho(project(), 'petr', 'Пётр', true), 'anna', 'Анна', true), { id: 'a', text: 'Собрать щиток' });
    expect(closeCrew(p).team).toMatchObject({ who: [], tasks: [{ id: 'a' }] });
    const own = project();
    expect(closeCrew(own)).toBe(own);
  });

  it('добавляет, меняет и удаляет задачу, пустую не сохраняет', () => {
    const p = putTask(putTask(project(), { id: 'a', text: '  Собрать   щиток ', kind: 'build' }), { id: 'b', text: 'Замеры', who: 'petr', due: '2026-12-28' });
    expect(p.team?.tasks).toEqual([{ id: 'a', text: 'Собрать щиток', kind: 'build' }, { id: 'b', text: 'Замеры', who: 'petr', due: '2026-12-28' }]);
    expect(putTask(p, { id: 'c', text: '   ' })).toBe(p);
    expect(putTask(p, { id: 'a', text: 'Собрать и промаркировать' }).team?.tasks?.[0]).toEqual({ id: 'a', text: 'Собрать и промаркировать' });
    expect(delTask(p, 'a').team?.tasks?.map(t => t.id)).toEqual(['b']);
    expect(putTask(p, { id: 'd', text: 'я'.repeat(400) }).team?.tasks?.[2].text).toHaveLength(TASK_TEXT_MAX);
  });

  it('не добавляет задач больше предела', () => {
    let p = project();
    for (let i = 0; i < TASKS_MAX + 3; i++) p = putTask(p, { id: 't' + i, text: 'Задача ' + i });
    expect(p.team?.tasks).toHaveLength(TASKS_MAX);
    expect(putTask(p, { id: 't0', text: 'Другая' }).team?.tasks?.[0].text).toBe('Другая');
  });

  it('убирает отметку вместе с задачей', () => {
    const p = tickTask(putTask(project(), { id: 'a', text: 'Собрать щиток' }), 'a', true, 1000);
    expect(tasksOf(p, '2026-12-23')[0].done).toBe(true);
    expect(delTask(p, 'a').team?.marks).toEqual({});
  });

  it('возвращает удалённую задачу на прежнее место вместе с отметкой', () => {
    const p = tickTask(putTask(putTask(project(), { id: 'a', text: 'Собрать щиток' }), { id: 'b', text: 'Проложить кабель' }), 'a', true, 1000);
    const back = backTask(delTask(p, 'a'), p, 'a');
    expect(back.team?.tasks).toEqual(p.team?.tasks);
    expect(back.team?.marks).toEqual(p.team?.marks);
    expect(backTask(back, p, 'a')).toBe(back);
  });

  it('отмечает задачу от имени руководителя и снимает отметку более поздним временем', () => {
    const p = tickTask(putTask(project(), { id: 'a', text: 'Собрать щиток' }), 'a', true, 1000);
    expect(p.team?.marks?.['task:a']).toEqual({ v: 'done', at: 1000, by: '' });
    expect(tickTask(p, 'a', false, 500).team?.marks?.['task:a']).toEqual({ v: '', at: 1001, by: '' });
  });

  it('отвечает на вопрос и хранит заметку без лишних пробелов по краям', () => {
    const p: Project = { ...project(), team: { who: ['petr'], names: {}, says: [{ id: 'q', by: 'petr', at: 5, text: 'Где стояк?' }] } };
    expect(answerSay(p, 'q', ' В нише у двери ').team?.says?.[0].re).toBe('В нише у двери');
    expect(answerSay(p, 'q', 'о'.repeat(900)).team?.says?.[0].re).toHaveLength(SAY_TEXT_MAX);
    expect(answerSay(p, 'q', '  ')).toBe(p);
    expect(putNote(p, 'Ключи у консьержа\nКод 12').team?.note).toBe('Ключи у консьержа\nКод 12');
    expect(putNote(putNote(p, 'Ключи'), '').team?.note).toBeUndefined();
  });

  it('не отдаёт бригаде заметки к группам', () => {
    const p = project();
    const q = { ...p, lines: p.lines.map((l, i) => (i ? l : { ...l, notes: [{ id: 'n', at: 1, text: 'Просил скидку', done: false }] })) } as Project;
    expect(JSON.stringify(teamCopy(q))).not.toContain('скидку');
  });
});

describe('Ссылка-приглашение', () => {
  it('читается обратно и не путается с другими ссылками', () => {
    const url = teamUrl({ lead: 'uid123', code: ID }, 'https://amplirb.web.app/#work');
    expect(url).toBe('https://amplirb.web.app/#t=uid123.' + ID);
    expect(readTeamHash(new URL(url).hash)).toEqual({ lead: 'uid123', code: ID });
    for (const h of ['', '#t=', '#t=uid123', '#t=uid123.abc', '#b=uid123.' + ID, '#t=a/b.' + ID, '#t=uid123.' + ID + '.x']) expect(readTeamHash(h)).toBeNull();
  });

  it('текст называет бригаду, роль и срок', () => {
    const t = inviteText('Электро Плюс', 'work', Date.UTC(2026, 11, 30, 9), 'https://amplirb.web.app/#t=x');
    expect(t).toContain('«Электро Плюс»');
    expect(t).toContain('монтажник');
    expect(t).toContain('30.12.2026');
    expect(t).toContain('https://amplirb.web.app/#t=x');
  });
});
