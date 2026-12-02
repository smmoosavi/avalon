import { Box, Button } from '@mui/material';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, within } from 'storybook/test';
import { StoryLayoutJson } from './story-layout-json';
import { LayoutRenderer } from './Layout';
import { LayoutProvider } from './LayoutRuntime';
import { viewer } from './story-examples';
import { Canvas, PendingContext, viewers } from './viewer-story-examples';
import type { Layout } from './types';

const meta = { title: 'Layouts/Viewer composition/Tests', component: Canvas } satisfies Meta<typeof Canvas>;
export default meta;
type Story = StoryObj<typeof meta>;

function RecoveryFixture() {
  const [broken, setBroken] = useState(true);
  const layout: Layout = { type: 'stack', id: 'recovery', options: { direction: 'horizontal' }, items: [
    { size: '1fr', content: broken
      ? { type: 'viewer', id: 'replaceable', kind: 'sampleError', options: { message: 'Intentional story error' } }
      : { ...viewer('recovered'), id: 'replaceable' } },
    { size: '1fr', content: viewer('neighbor') },
  ] };
  return <>
    <Button onClick={() => setBroken(false)}>Replace failed viewer</Button>
    <Canvas layout={layout} />
  </>;
}
export const ErrorIsolationAndRecovery: Story = {
  args: { layout: viewer('unused') },
  render: () => <RecoveryFixture />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('alert')).toHaveTextContent('Unable to display this view.');
    await userEvent.click(canvas.getByRole('button', { name: 'neighbor count 0' }));
    await userEvent.click(canvas.getByRole('button', { name: 'Replace failed viewer' }));
    await expect(canvas.getByRole('button', { name: 'recovered count 0' })).toBeVisible();
    await expect(canvas.getByRole('button', { name: 'neighbor count 1' })).toBeVisible();
  },
};

function SuspensionFixture() {
  const [resource] = useState(() => {
    let resolve!: (value: string) => void;
    const promise = new Promise<string>((done) => { resolve = done; });
    return { promise, resolve };
  });
  const layout: Layout = { type: 'stack', id: 'suspension', options: { direction: 'horizontal' }, items: [
    { size: '1fr', content: { type: 'viewer', id: 'async', kind: 'sampleAsync', options: { title: 'Sample' } } },
    { size: '1fr', content: viewer('neighbor') },
  ] };
  return <>
    <Button onClick={() => resource.resolve('Ready')}>Resolve sample</Button>
    <StoryLayoutJson layout={layout}><Box sx={{ width: '100%', height: 480 }}>
      <PendingContext value={resource.promise}>
        <LayoutProvider viewers={viewers} suspenseFallback={<Box role="status">Waiting for sample</Box>}>
          <LayoutRenderer layout={layout} />
        </LayoutProvider>
      </PendingContext>
    </Box></StoryLayoutJson>
  </>;
}
export const SuspensionIsolation: Story = {
  args: { layout: viewer('unused') },
  render: () => <SuspensionFixture />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('status')).toHaveTextContent('Waiting for sample');
    await userEvent.click(canvas.getByRole('button', { name: 'neighbor count 0' }));
    await userEvent.click(canvas.getByRole('button', { name: 'Resolve sample' }));
    await expect(await canvas.findByText('Sample: Ready')).toBeVisible();
    await expect(canvas.getByRole('button', { name: 'neighbor count 1' })).toBeVisible();
  },
};
