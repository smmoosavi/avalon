import { expect } from 'storybook/test';

export const rect = (canvas: HTMLElement, id: string) => {
  const el = canvas.querySelector(`[data-layout-id="${id}"]`);
  if (!el) throw new Error(`Missing layout ${id}`);
  return el.getBoundingClientRect();
};
export const near = (actual: number, expected: number) => expect(Math.abs(actual - expected)).toBeLessThan(1.5);
