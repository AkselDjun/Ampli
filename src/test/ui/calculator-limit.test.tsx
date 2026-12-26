import { expect, it } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { CALCS } from '../../calc/Calcs';

it('does not answer for 500 m when the length is 600 m', () => {
  const Page = CALCS.cable;
  const { container } = render(<Page />);
  const [kw, len] = Array.from(container.querySelectorAll('input[type="text"]')) as HTMLInputElement[];
  const read = (v: string) => {
    fireEvent.change(len, { target: { value: v } });
    return { out: container.querySelector('.cp-out')?.textContent ?? '', bad: container.querySelector('.f-err')?.textContent ?? '' };
  };
  fireEvent.change(kw, { target: { value: '2' } });
  const near = read('500');
  const far = read('600');
  expect(near.out).toMatch(/Потеря напряжения/);
  expect(far.bad !== '' || far.out !== near.out).toBe(true);
});
