import { Box, Button as MuiButton, Stack } from '@mui/material';
import type { StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { useState } from 'react';
import { useFn } from '@forminator/react-wire';

import { SubmitButton, SubmitIconButton } from '../submit-button';

import { useSubmitWire, useSubmit } from '../submit-wire';
import { defer } from '../defer';

export function SubmitExample({ fast = false, icon = false }: { fast?: boolean; icon?: boolean }) {
  const submit$ = useSubmitWire<number>();
  const [request, setRequest] = useState(() => defer<number>());
  const [result, setResult] = useState('ready');
  useSubmit(submit$, () => fast ? Promise.resolve(42) : request.promise);
  useFn(submit$, 'success', value => setResult('saved '+value));
  useFn(submit$, 'error', () => setResult('failed'));
  const Button = icon ? SubmitIconButton : SubmitButton;
  return <Stack spacing={2} sx={{ alignItems: 'flex-start' }}>
    <Box sx={{ minHeight: 48, display: 'flex', alignItems: 'center' }}><Button submit$={submit$} aria-label="Save changes">{icon ? <svg data-testid="submit-icon" width="24" height="24" fill="currentColor"><circle cx="12" cy="12" r="10" /></svg> : 'Save changes'}</Button></Box>
    <Box component="output" sx={{ minHeight: 24 }}>{result}</Box>
    <Stack direction="row" spacing={1.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
    <MuiButton onClick={() => request.resolve(42)}>Resolve</MuiButton>
    <MuiButton onClick={() => request.reject(new Error('expected'))}>Reject</MuiButton>
    <MuiButton onClick={() => { setRequest(defer<number>()); setResult('ready'); }}>Reset</MuiButton>
    </Stack>
  </Stack>;
}
export const lifecycle: StoryObj['play'] = async ({ canvas, userEvent }) => {
  const save = canvas.getByRole('button', { name: 'Save changes' });
  const rect = save.getBoundingClientRect();
  const controlPositions = () => ['Resolve', 'Reject', 'Reset'].map(name => {
    const { x, y, width, height } = canvas.getByRole('button', { name }).getBoundingClientRect();
    return { x, y, width, height };
  });
  const initialControls = controlPositions();
  await userEvent.click(save);
  await expect(save).toBeDisabled();
  await waitFor(() => expect(canvas.getByRole('progressbar')).toBeVisible());
  await expect(save.getBoundingClientRect().width).toBe(rect.width);
  await expect(save.getBoundingClientRect().height).toBe(rect.height);
  await userEvent.click(canvas.getByText('Reject'));
  await waitFor(() => expect(save).toBeEnabled());
  await expect(canvas.getByRole('status')).toHaveTextContent('failed');
  await expect(controlPositions()).toEqual(initialControls);
  await expect(canvas.queryByRole('progressbar')).not.toBeInTheDocument();
  await userEvent.click(canvas.getByText('Reset'));
  await userEvent.click(save);
  await userEvent.click(canvas.getByText('Resolve'));
  await waitFor(() => expect(canvas.getByRole('status')).toHaveTextContent('saved 42'));
  await expect(save).toBeEnabled();
  await expect(controlPositions()).toEqual(initialControls);
};
