import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { catchError } from '../store/errcatch';
import { BOOT_KEY, KEY, clearProjects, readProjects } from '../store/storage';
import { clearLocation } from '../app/location';
import { backupArchive } from '../store/backup';
import { LIB_KEY } from '../store/lib';
import { download } from './download';
import { Button } from './kit';

const backup = async (): Promise<{ name: string; text: string }> => {
  const out: Record<string, unknown> = {};
  [KEY, BOOT_KEY, LIB_KEY].forEach(k => {
    try {
      const v = localStorage.getItem(k);
      if (v !== null) out[k] = JSON.parse(v);
    } catch (e) {
      void e;
    }
  });
  out.projects = await readProjects();
  const archive = await backupArchive(out.projects as Awaited<ReturnType<typeof readProjects>>);
  const result = { name: archive.name, text: JSON.stringify({ ...out, ...JSON.parse(archive.text) }) };
  return result;
};

export class Boundary extends Component<{ children: ReactNode }, { err: boolean; message: string; saved: boolean }> {
  state = { err: false, message: '', saved: false };

  static getDerivedStateFromError(): { err: boolean; message: string; saved: boolean } {
    return { err: true, message: '', saved: false };
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    catchError('render', error, info.componentStack ?? '');
  }

  report = async (): Promise<void> => {
    try {
      const { problemFile } = await import('./problem');
      const file = await problemFile('Экран «Что-то пошло не так»');
      download(file.name, file.text, 'text/plain;charset=utf-8');
      this.setState({ message: 'Отчёт скачан. Отправьте файл разработчику, в нём нет данных проектов.' });
    } catch (e) {
      void e;
      this.setState({ message: 'Не удалось подготовить отчёт об ошибке.' });
    }
  };

  save = async (): Promise<void> => {
    try {
      const file = await backup();
      download(file.name, file.text, 'application/json');
      this.setState({ message: 'Копия подготовлена. Проверьте папку загрузок.' });
    } catch (e) {
      void e;
      this.setState({ message: 'Не удалось подготовить полную копию. Данные не удалены.' });
    }
  };

  keep = async (): Promise<boolean> => {
    const picker = (window as Window & { showSaveFilePicker?: (options: object) => Promise<{ createWritable: () => Promise<{ write: (data: string) => Promise<void>; close: () => Promise<void> }> }> }).showSaveFilePicker;
    try {
      const file = await backup();
      if (!picker) {
        download(file.name, file.text, 'application/json');
        this.setState({ saved: true, message: 'Копия скачана, данные пока на месте. Проверьте файл в загрузках и нажмите «Копия у меня, начать заново».' });
        return false;
      }
      const handle = await picker({ suggestedName: file.name });
      const stream = await handle.createWritable();
      await stream.write(file.text);
      await stream.close();
      return true;
    } catch (e) {
      void e;
      this.setState({ message: 'Не удалось подтвердить сохранение копии. Данные не удалены. Скачайте копию отдельно и проверьте файл.' });
      return false;
    }
  };

  reset = async (): Promise<void> => {
    if (!this.state.saved && !(await this.keep())) return;
    try {
      localStorage.removeItem(KEY);
      localStorage.removeItem(BOOT_KEY);
    } catch (e) {
      void e;
    }
    await clearProjects().catch(() => undefined);
    clearLocation();
    window.location.reload();
  };

  render(): ReactNode {
    if (!this.state.err) return this.props.children;
    return (
      <main className="crash" role="alert">
        <h1>Что-то пошло не так</h1>
        <p>Приложение не смогло показать проект. Скорее всего, данные проекта повреждены. Скачайте резервную копию, чтобы ничего не потерять, и перезагрузите страницу.</p>
        <div className="crash-act">
          <Button onClick={() => void this.save()}>Скачать резервную копию</Button>
          <Button onClick={() => window.location.reload()}>Перезагрузить</Button>
          <Button variant="ghost" onClick={() => void this.report()}>Скачать отчёт об ошибке</Button>
          <Button variant="danger" onClick={() => void this.reset()}>{this.state.saved ? 'Копия у меня, начать заново' : 'Скачать копию и начать заново'}</Button>
        </div>
        {this.state.message && <p role="status">{this.state.message}</p>}
      </main>
    );
  }
}
