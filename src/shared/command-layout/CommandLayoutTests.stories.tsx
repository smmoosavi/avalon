import { Box, Button } from '@mui/material';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, within } from 'storybook/test';

import { StoryLayoutJson } from './story-layout-json';
import { LayoutRenderer } from './Layout';
import { LayoutProvider } from './LayoutRuntime';
import * as examples from './CommandLayout.stories';
import { near, rect } from './story-checks';
import { Example, storyViewers } from './story-examples';
import type { Layout, TabsLayout } from './types';

const meta = { title: 'Layouts/Command layout/Tests', component: Example } satisfies Meta<typeof Example>;
export default meta;
type Story = StoryObj<typeof meta>;

function EditableTabs({ layout }: { layout: Layout }) {
  const [current, setCurrent] = useState(layout as TabsLayout);
  return <>
    <Button onClick={() => setCurrent({ ...current, items: [...current.items].reverse() })}>Reverse tabs</Button>
    <Button onClick={() => setCurrent({ ...current, items: current.items.filter((item) => item.id !== 'one') })}>Remove first</Button>
    <Button onClick={() => setCurrent({ ...current, items: [] })}>Clear tabs</Button>
    <Example layout={current} />
  </>;
}
const tabChecks = (vertical: boolean): Story['play'] => async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const first = canvas.getByRole('tab', { name: 'First' });
  await userEvent.click(canvas.getByRole('button', { name: 'A count 0' }));
  await userEvent.click(first);
  await userEvent.keyboard(vertical ? '{ArrowDown}{Enter}' : '{ArrowRight}{Enter}');
  const second = canvas.getByRole('tab', { name: 'Second' });
  await expect(second).toHaveAttribute('aria-selected', 'true');
  const active = canvas.getByRole('tabpanel');
  await expect(active).toHaveAttribute('aria-labelledby', second.id);
  await expect(second).toHaveAttribute('aria-controls', active.id);
  await userEvent.keyboard('{End}{Enter}');
  await expect(canvas.getByRole('tab', { name: 'Third' })).toHaveAttribute('aria-selected', 'true');
  await userEvent.keyboard('{Home}{Enter}');
  await expect(first).toHaveAttribute('aria-selected', 'true');
  await expect(canvas.getByRole('button', { name: 'A count 1' })).toBeVisible();
  await userEvent.click(canvas.getByRole('button', { name: 'Reverse tabs' }));
  await expect(first).toHaveAttribute('aria-selected', 'true');
  await expect(canvas.getByRole('button', { name: 'A count 1' })).toBeVisible();
  await userEvent.click(canvas.getByRole('button', { name: 'Remove first' }));
  await expect(canvas.getByRole('tab', { name: 'Third' })).toHaveAttribute('aria-selected', 'true');
  await expect(canvas.getByRole('tabpanel')).toBeVisible();
  await userEvent.click(canvas.getByRole('button', { name: 'Clear tabs' }));
  expect(canvas.queryAllByRole('tab')).toHaveLength(0);
  expect(canvas.queryAllByRole('tabpanel')).toHaveLength(0);
};

export const BoundedOverflow: Story = {
  ...examples.BoundedOverflow,
  tags: ['test'],
  play: async ({ canvasElement }) => {
    const root = canvasElement.querySelector('[data-layout-id="root"]')!;
    const leaf = canvasElement.querySelector('[data-layout-id="overflow"] [data-layout-wrapper="panel"]')!;
    near(root.scrollWidth, root.clientWidth); near(root.scrollHeight, root.clientHeight);
    expect(leaf.scrollWidth).toBeGreaterThan(leaf.clientWidth);
    expect(leaf.scrollHeight).toBeGreaterThan(leaf.clientHeight);
    leaf.scrollTop = 100; leaf.scrollLeft = 100;
    expect(leaf.scrollTop).toBe(100); expect(leaf.scrollLeft).toBe(100);
    near(rect(canvasElement, 'B').width, rect(canvasElement, 'overflow').width);
  },
};

export const NestedTabs: Story = {
  ...examples.NestedTabs,
  tags: ['test'],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    expect(canvas.getAllByRole('tablist')).toHaveLength(2);
    await userEvent.click(canvas.getByRole('tab', { name: 'Second' }));
    expect(canvas.getAllByRole('tabpanel')).toHaveLength(2);
    await userEvent.click(canvas.getByRole('tab', { name: 'Split views' }));
    expect(canvas.getAllByRole('tablist')).toHaveLength(1);
    const split = canvas.getByRole('tabpanel');
    near(rect(split, 'C').width, rect(split, 'A').width * 2);
  },
};

export const HorizontalTabs: Story = {
  ...examples.HorizontalTabs,
  tags: ['test'],
  render: (args) => <EditableTabs {...args} />,
  play: tabChecks(false),
};
export const VerticalTabs: Story = {
  ...examples.VerticalTabs,
  tags: ['test'],
  render: (args) => <EditableTabs {...args} />,
  play: tabChecks(true),
};

export const NarrowVerticalTabs: Story = {
  ...examples.VerticalTabs,
  tags: ['test'],
  render: ({ layout }) => <StoryLayoutJson layout={layout}><Box sx={{ width: 160, height: 480 }}>
    <LayoutProvider viewers={storyViewers}><LayoutRenderer layout={layout} /></LayoutProvider>
  </Box></StoryLayoutJson>,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const strip = canvas.getByRole('tablist').getBoundingClientRect();
    for (const tab of canvas.getAllByRole('tab')) {
      const bounds = tab.getBoundingClientRect();
      expect(bounds.right).toBeLessThanOrEqual(strip.right + 1);
      const text = document.createRange();
      text.selectNodeContents(tab);
      const label = text.getBoundingClientRect();
      expect(label.left).toBeGreaterThanOrEqual(bounds.left - 1);
      expect(label.right).toBeLessThanOrEqual(bounds.right + 1);
      expect(tab.scrollWidth).toBeLessThanOrEqual(tab.clientWidth + 1);
    }
    await userEvent.click(canvas.getByRole('tab', { name: 'Second' }));
    await expect(canvas.getByRole('tab', { name: 'Second' })).toHaveAttribute('aria-selected', 'true');
  },
};
