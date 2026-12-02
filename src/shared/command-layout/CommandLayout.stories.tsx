import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

import { near, rect } from './story-checks';
import { Example, viewer } from './story-examples';
import type { TabsLayout } from './types';

// Read-only assertions share the demos. State-changing automation lives in Tests.
const meta = { title: 'Layouts/Command layout', component: Example } satisfies Meta<typeof Example>;
export default meta;
type Story = StoryObj<typeof meta>;

export const HorizontalStack: Story = {
  args: { layout: { type: 'stack', id: 'root', options: { direction: 'horizontal', gap: 12 }, items: [
    { size: '25%', content: viewer('A', 'Build output') }, { size: '75%', content: viewer('B') },
  ] } },
  play: async ({ canvasElement }) => {
    const a = rect(canvasElement, 'A'), b = rect(canvasElement, 'B'), root = rect(canvasElement, 'root');
    near(a.width, (root.width - 12) / 4);
    near(b.width, a.width * 3);
    near(b.left - a.right, 12);
    near(b.right, root.right);
  },
};
export const VerticalStack: Story = {
  args: { layout: { type: 'stack', id: 'root', options: { direction: 'vertical', gap: 10 }, items: [
    { size: '100px', content: viewer('A') }, { size: '1fr', content: viewer('B') }, { size: '2fr', content: viewer('C') },
  ] } },
  play: async ({ canvasElement }) => {
    const a = rect(canvasElement, 'A'), b = rect(canvasElement, 'B'), c = rect(canvasElement, 'C');
    near(a.height, 100); near(c.height, b.height * 2); near(b.top - a.bottom, 10); near(c.top - b.bottom, 10);
  },
};
export const IndependentSplits: Story = {
  args: { layout: { type: 'stack', id: 'root', options: { direction: 'horizontal' }, items: [
    { size: '1fr', content: { type: 'stack', id: 'left', options: { direction: 'vertical' }, items: [
      { size: '30%', content: viewer('A') }, { size: '1fr', content: viewer('B') },
    ] } },
    { size: '2fr', content: { type: 'stack', id: 'right', options: { direction: 'vertical' }, items: [
      { size: '70%', content: viewer('C') }, { size: '1fr', content: viewer('D') },
    ] } },
  ] } },
  play: async ({ canvasElement }) => {
    const a = rect(canvasElement, 'A'), b = rect(canvasElement, 'B'), c = rect(canvasElement, 'C');
    near(c.width, a.width * 2); near(a.height, (480 - 8) * .3); near(c.height, (480 - 8) * .7);
    expect(c.bottom - a.bottom).toBeGreaterThan(100); near(b.top - a.bottom, 8);
  },
};
export const SharedGridTracks: Story = {
  args: { layout: { type: 'grid', id: 'grid', options: { gap: 10, columns: ['1fr', '2fr', '1fr'], rows: ['1fr', '1fr'] }, items: [
    { column: 1, row: 1, rowSpan: 2, content: viewer('G') },
    { column: 2, row: 1, columnSpan: 2, content: viewer('H') },
    { column: 2, row: 2, content: viewer('I') },
    { column: 3, row: 2, content: viewer('J') },
  ] } },
  play: async ({ canvasElement }) => {
    const a = rect(canvasElement, 'G'), b = rect(canvasElement, 'H'), c = rect(canvasElement, 'I'), d = rect(canvasElement, 'J');
    near(a.height, 480); near(b.left, c.left); near(b.right, d.right); near(c.width, d.width * 2);
    near(b.width, c.width + d.width + 10); near(c.top - b.bottom, 10); near(c.left - a.right, 10);
  },
};
export const BoundedOverflow: Story = {
  tags: ['!test'],
  args: { layout: { type: 'stack', id: 'root', options: { direction: 'horizontal' }, items: [
    { size: '1fr', content: viewer('overflow') }, { size: '1fr', content: viewer('B') },
  ] } },
};
const tabs = (orientation: TabsLayout['options']['orientation']): TabsLayout => ({ type: 'tabs', id: 'tabs', options: { label: 'Command views', orientation }, items: [
    { id: 'one', label: 'First', content: viewer('A') },
    { id: 'two', label: 'Second', content: SharedGridTracks.args!.layout },
    { id: 'three', label: 'Third', content: viewer('Z') },
  ] });
export const HorizontalTabs: Story = { tags: ['!test'], args: { layout: tabs('horizontal') } };
export const VerticalTabs: Story = { tags: ['!test'], args: { layout: tabs('vertical') } };
export const NestedTabs: Story = {
  tags: ['!test'],
  args: { layout: { ...tabs('horizontal'), items: [
    { id: 'nested', label: 'Nested views', content: { ...tabs('vertical'), id: 'inner' } },
    { id: 'split', label: 'Split views', content: IndependentSplits.args!.layout },
  ] } },
};

export const DecimalWeights: Story = {
  args: { layout: { type: 'stack', id: 'decimal-stack', options: { direction: 'horizontal' }, items: [
    { size: '0.2fr', content: viewer('A') },
    { size: '0.3fr', content: { type: 'grid', id: 'decimal-grid', options: { columns: ['0.2fr', '0.3fr'], rows: ['0.2fr', '0.3fr'] }, items: [
        { column: 1, row: 1, content: viewer('G') },
        { column: 2, row: 2, content: viewer('H') },
      ] } },
  ] } },
  play: async ({ canvasElement }) => {
    const stack = rect(canvasElement, 'decimal-stack'), grid = rect(canvasElement, 'decimal-grid');
    const a = rect(canvasElement, 'A'), g = rect(canvasElement, 'G'), h = rect(canvasElement, 'H');
    near(grid.right, stack.right); near(a.width / grid.width, 2 / 3);
    near(a.width, (stack.width - 8) * .4);
    near(g.width, (grid.width - 8) * .4); near(h.width, (grid.width - 8) * .6);
    near(g.height, (grid.height - 8) * .4); near(h.height, (grid.height - 8) * .6);
    near(h.right, grid.right); near(h.bottom, grid.bottom);
  },
};
