import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { near } from './story-checks';
import { viewer } from './story-examples';
import { Canvas } from './viewer-story-examples';
import type { WrapperDefinition } from './types';

const meta = { title: 'Layouts/Viewer composition', component: Canvas } satisfies Meta<typeof Canvas>;
export default meta;
type Story = StoryObj<typeof meta>;

export const StaticElementsAndWrappers: Story = {
  args: { layout: { type: 'stack', id: 'group', wrap: [{ type: 'withTitle', options: { title: 'Shared workspace title' } }], options: { direction: 'horizontal' }, items: [
      { size: '1fr', content: { ...viewer('one', 'First filler'), wrap: [
        { type: 'sampleFrame', options: { label: 'Outer frame' } },
        { type: 'withTitle', options: { title: 'Wrapper title' } },
        { type: 'panel' },
      ] } },
      { size: '1fr', content: viewer('two', 'Second filler') },
      { size: '1fr', content: { type: 'viewer', id: 'list', kind: 'sampleList',
        options: { items: ['Context item one', 'Context item two'] }, wrap: [{ type: 'panel' }] } },
    ] } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('First filler · preset')).toBeVisible();
    await expect(canvas.getByText('Second filler · preset')).toBeVisible();
    await expect(canvas.getByText('Context item two')).toBeVisible();
    const frame = canvas.getByLabelText('Outer frame');
    const title = within(frame).getByRole('heading', { name: 'Wrapper title' });
    const panel = frame.querySelector('[data-layout-wrapper="panel"]')!;
    expect(panel.closest('[data-layout-wrapper="withTitle"]')).toContainElement(title);
    near(panel.getBoundingClientRect().top, title.getBoundingClientRect().bottom);
    near(panel.getBoundingClientRect().bottom, frame.getBoundingClientRect().bottom - 2);
    const group = canvas.getByRole('heading', { name: 'Shared workspace title' }).parentElement!;
    near(group.getBoundingClientRect().height, 480);
  },
};

export const MissingRegistrations: Story = {
  args: { layout: { type: 'stack', id: 'missing', options: { direction: 'horizontal' }, items: [
    { size: '1fr', content: { type: 'viewer', id: 'unregistered-command', kind: 'command', options: { commandId: 'build' } } },
    // Simulate an unknown kind arriving from a saved definition, before future boundary validation.
    { size: '1fr', content: { ...viewer('unknown-wrapper'), wrap: [{ type: 'unregistered' } as unknown as WrapperDefinition] } },
    { size: '1fr', content: viewer('healthy') },
  ] } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('Unknown viewer: command')).toBeVisible();
    await expect(canvas.getByText('Unknown wrapper: unregistered')).toBeVisible();
    await expect(canvas.getByRole('button', { name: 'healthy count 0' })).toBeVisible();
  },
};
