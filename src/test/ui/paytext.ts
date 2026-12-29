export const payLeftOf = (el: HTMLElement): number => Math.round(Number((el.querySelector('.pay-big')?.textContent ?? '').replace(/[^\d,]/g, '').replace(',', '.')) * 100);
