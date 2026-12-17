import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Button, Field, IconButton, Kpi, KpiCell, KpiStrip, buttonClass } from '../../ui/kit';
import { ArmButton } from '../../ui/common';

describe('kit', () => {
  it('builds button classes from variant and size', () => {
    expect(buttonClass()).toBe('btn');
    expect(buttonClass('primary', 'sm', 'add-b')).toBe('btn primary sm add-b');
    render(<Button variant="danger" onClick={vi.fn()}>Удалить</Button>);
    const b = screen.getByRole('button', { name: 'Удалить' });
    expect(b).toHaveClass('btn', 'danger');
    expect(b).toHaveAttribute('type', 'button');
  });

  it('labels icon buttons and shows the tip only when given', () => {
    render(<><IconButton label="Удалить фото" tip="Удалить фото">x</IconButton><IconButton label="Закрыть" className="pal-x">y</IconButton></>);
    const a = screen.getByRole('button', { name: 'Удалить фото' });
    expect(a).toHaveClass('icon-btn');
    expect(a).toHaveAttribute('data-tip', 'Удалить фото');
    const b = screen.getByRole('button', { name: 'Закрыть' });
    expect(b).toHaveClass('icon-btn', 'pal-x');
    expect(b).not.toHaveAttribute('data-tip');
  });

  it('ties the label to the control and shows a hint', () => {
    const { container } = render(<Field id="x1" label="Длина, м" hint="до щитка" wide className="len-f"><input id="x1" /></Field>);
    expect(screen.getByLabelText('Длина, м')).toBe(container.querySelector('#x1'));
    expect(container.firstElementChild).toHaveClass('f', 'wide', 'len-f');
    expect(container.querySelector('small')?.textContent).toBe('до щитка');
  });

  it('renders an armed action as a link or a button', () => {
    render(<><ArmButton link className="js-blank" label="С нуля" onRun={vi.fn()} /><ArmButton link label="Сброс" onRun={vi.fn()} /><ArmButton variant="ghost" size="sm" label="Пример" onRun={vi.fn()} /></>);
    expect(screen.getByRole('button', { name: 'С нуля' }).className).toBe('link js-blank');
    expect(screen.getByRole('button', { name: 'Сброс' }).className).toBe('link');
    expect(screen.getByRole('button', { name: 'Пример' }).className).toBe('btn ghost sm');
  });

  it('keeps an explicit button type and a plain icon button type', () => {
    render(<><Button type="submit">Сохранить</Button><IconButton label="Меню" type="submit">m</IconButton></>);
    expect(screen.getByRole('button', { name: 'Сохранить' })).toHaveAttribute('type', 'submit');
    expect(screen.getByRole('button', { name: 'Меню' })).toHaveAttribute('type', 'submit');
  });

  it('renders a summary strip with plain, toned, text and clickable cells', () => {
    const onClick = vi.fn();
    const { container } = render(
      <KpiStrip label="Сводка" className="cp" data-tour="summary">
        <KpiCell className="cp-stage"><span>Этап</span></KpiCell>
        <Kpi label="Мощность" value="9,4" unit="кВт" sub="из 12" lead={<i className="ring" />} onClick={onClick} className="cp-pow" meter={<span className="track" />} />
        <Kpi label="Ток" value="41" tone="bad" action={<button type="button">Разделить</button>}>доп</Kpi>
        <Kpi label="Копия" value="Сегодня" text tone="none" />
        <Kpi label="Ноль" value={0} unit={0} />
      </KpiStrip>
    );
    const strip = screen.getByRole('region', { name: 'Сводка' });
    expect(strip).toHaveClass('ks', 'cp');
    expect(strip).toHaveAttribute('data-tour', 'summary');
    expect(container.querySelector('.ks-c.cp-stage')).not.toBeNull();
    const pow = screen.getByRole('button', { name: /Мощность/ });
    expect(pow).toHaveClass('ks-c', 'cp-pow');
    expect(pow.querySelector('.ks-row .ring')).not.toBeNull();
    expect(pow.querySelector('.ks-col .ks-v')?.textContent).toBe('9,4 кВт');
    expect(pow.querySelector('.ks-s')?.textContent).toBe('из 12');
    expect(pow.querySelector('.track')).not.toBeNull();
    fireEvent.click(pow);
    expect(onClick).toHaveBeenCalledTimes(1);
    const cells = container.querySelectorAll('div.ks-c');
    expect(cells[1]).toHaveClass('bad');
    expect(cells[1].querySelector('.ks-a button')?.textContent).toBe('Разделить');
    expect(cells[1].textContent).toContain('доп');
    expect(cells[1].querySelector('.ks-s')).toBeNull();
    expect(cells[2].className).toBe('ks-c');
    expect(cells[2].querySelector('.ks-v')).toHaveClass('ks-t');
    expect(cells[2].querySelector('small')).toBeNull();
    expect(cells[3].querySelector('.ks-v')?.textContent).toBe('0 0');
  });
});
