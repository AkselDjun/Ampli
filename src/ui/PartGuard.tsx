import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { catchError } from '../store/errcatch';
import { Sheet } from './common';
import { Button } from './kit';
import { toastBad } from './toast';

export const PART_CRASH_TITLE = 'Раздел не открылся';
export const PART_CRASH_TEXT = 'В этом разделе произошла ошибка. Проекты целы, остальное приложение работает. Если ошибка повторится, откройте «Инструменты» → «Сообщить о проблеме».';

type Props = Record<string, unknown>;

const sameData = (a: Props, b: Props): boolean => Object.keys(b).every(k => a[k] === b[k] || typeof b[k] === 'function');

export class PartGuard extends Component<{ of: Props; quiet?: string; children: ReactNode }, { err: boolean }> {
  state = { err: false };

  static getDerivedStateFromError(): { err: boolean } {
    return { err: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    catchError('render', error, info.componentStack ?? '');
    if (this.props.quiet) toastBad(this.props.quiet);
  }

  componentDidUpdate(prev: { of: Props }): void {
    if (this.state.err && !sameData(prev.of, this.props.of)) this.retry();
  }

  retry = (): void => this.setState({ err: false });

  render(): ReactNode {
    const { of, quiet, children } = this.props;
    if (!this.state.err) return children;
    if (quiet) return null;
    const again = <Button variant="primary" onClick={this.retry}>Открыть ещё раз</Button>;
    if (typeof of.open === 'boolean' && typeof of.onClose === 'function') {
      return <Sheet open={of.open} onClose={of.onClose as () => void} title={PART_CRASH_TITLE} kind="dialog" footer={again}><p>{PART_CRASH_TEXT}</p></Sheet>;
    }
    return (
      <div className="box part-bad" role="alert">
        <b>{PART_CRASH_TITLE}</b>
        <p>{PART_CRASH_TEXT}</p>
        {again}
      </div>
    );
  }
}
