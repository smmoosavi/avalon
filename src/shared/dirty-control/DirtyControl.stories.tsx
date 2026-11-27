import { Box, Button, Stack, TextField } from '@mui/material';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { useCallback, useState, StrictMode } from 'react';
import { expect} from 'storybook/test';

import { DirtyControl, useIsDirty, useDirtyItem, useDirtyContext, useOnClean } from '../dirty-control';

function DirtyStatus({ name }: { name: string }) {
  return <output data-testid={name}>{useIsDirty() ? 'dirty' : 'clean'}</output>;
}
function Editable({ name }: { name: string }) {
  const [value, setValue] = useState('');
  const [baseline, setBaseline] = useState('');
  useDirtyItem(value !== baseline);
  useOnClean(useCallback(() => setBaseline(value), [value]));
  const dirty$ = useDirtyContext();
  return <Stack spacing={2} sx={{ alignItems: 'flex-start', p: 2, border: 1, borderColor: 'divider', borderRadius: 1, width: 'min(100%, 24rem)' }}>
    <TextField label={name} value={value} onChange={e => setValue(e.target.value)} size="small" fullWidth />
    <DirtyStatus name={name} /><Button onClick={() => dirty$.fns.clean()}>Clean {name}</Button></Stack>;
}
function DirtyExample() {
  const [mounted, setMounted] = useState(true);
  return <StrictMode><DirtyControl>
    <Stack spacing={3} sx={{ alignItems: 'flex-start' }}>
    <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}><Box sx={{ minWidth: 64 }}><DirtyStatus name="root" /></Box><RootClean /></Stack>
    {mounted && <DirtyControl><Editable name="first" /></DirtyControl>}
    <DirtyControl><Editable name="second" /></DirtyControl>
    <DirtyControl isolated><Editable name="isolated" /></DirtyControl>
    <Button onClick={() => setMounted(false)}>Unmount first</Button>
    </Stack>
  </DirtyControl></StrictMode>;
}
function RootClean() {
  const dirty$ = useDirtyContext();
  return <Button onClick={() => dirty$.fns.clean()}>Clean root</Button>;
}
export default { title: 'Wire/DirtyControl' } satisfies Meta;
export const NestedForms: StoryObj = {
  render: () => <DirtyExample />,
  play: async ({ canvas, userEvent }) => {
    const status = (name: string) => canvas.getByTestId(name);
    await userEvent.type(canvas.getByLabelText('first'), 'one');
    await expect(status('root')).toHaveTextContent('dirty');
    await expect(status('second')).toHaveTextContent('clean');
    await userEvent.type(canvas.getByLabelText('second'), 'two');
    await userEvent.click(canvas.getByText('Clean first'));
    await expect(status('first')).toHaveTextContent('clean');
    await expect(status('root')).toHaveTextContent('dirty');
    await userEvent.type(canvas.getByLabelText('isolated'), 'private');
    await userEvent.click(canvas.getByText('Clean root'));
    await expect(status('root')).toHaveTextContent('clean');
    await expect(status('isolated')).toHaveTextContent('dirty');
    await expect(canvas.getByLabelText('first')).toHaveValue('one');
    await userEvent.type(canvas.getByLabelText('first'), 'changed');
    await userEvent.click(canvas.getByText('Unmount first'));
    await expect(status('root')).toHaveTextContent('clean');
  },
};
