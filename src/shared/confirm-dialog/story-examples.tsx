import { useTheme } from '@mui/material/styles';
import { Box, Button, Stack, Typography } from '@mui/material';
import type { StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { useState } from 'react';
import { useFn, useWireValue } from '@forminator/react-wire';
import { ConfirmDialog } from './index';
import { ModalControl} from '../modal';
import { OpenButton } from '../open-button';
import { CloseOnSuccess, OpenSubmitWireLogic } from '../open-submit';
import { useSubmitWire, useSubmit } from '../submit-wire';
import { useOpenWire } from '../open-wire';
import { defer } from '../defer';

export function ConfirmExample({ custom = false }: { custom?: boolean }) {
  const { error } = useTheme().palette;
  const open$ = useOpenWire();
  const open = useWireValue(open$);
  const submit$ = useSubmitWire();
  const [request, setRequest] = useState(() => defer());
  const [status, setStatus] = useState('ready');
  useSubmit(submit$, () => request.promise);
  useFn(submit$, 'success', () => setStatus('saved'));
  useFn(submit$, 'error', () => setStatus('failed'));
  return <ModalControl submit$={submit$} open$={open$}>
    <Stack spacing={2} sx={{ alignItems: 'flex-start' }}>
    <Box sx={{ display: 'grid', gridTemplateColumns: '6rem 6rem', gap: 1 }}>
    <span>Dialog</span><output data-testid="open-state">{open ? 'open' : 'closed'}</output>
    <OpenSubmitWireLogic noCloseOnSubmitting /><CloseOnSuccess />
    <span>Submission</span><output data-testid="submit-status">{status}</output>
    </Box>
    <OpenButton data-error-bg={error.main} data-error-text={error.contrastText}>Open confirmation</OpenButton>
    </Stack>
    <ConfirmDialog header="Delete item" cancelText={custom ? 'No' : undefined} confirmText={custom ? 'Yes' : undefined}>
      <Stack spacing={3}>
      <Typography>Are you sure?</Typography>
      <Stack direction="row" spacing={1.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
      <Button onClick={() => request.resolve()}>Resolve request</Button>
      <Button onClick={() => request.reject(new Error('expected'))}>Reject request</Button>
      <Button onClick={() => { setRequest(defer()); setStatus('ready'); }}>Reset request</Button>
      </Stack>
      </Stack>
    </ConfirmDialog>
  </ModalControl>;
}
export const ConfirmCancelAndLifecycle: StoryObj = {
  render: () => <ConfirmExample />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const body = within(canvasElement.ownerDocument.body);
    const open = canvas.getByRole('button', { name: 'Open confirmation' });
    await userEvent.click(open);
    await waitFor(() => expect(body.getByRole('dialog', { name: 'Delete item' })).toBeVisible());
    await expect(body.getByRole('button', { name: 'Confirm' })).toHaveStyle({
      backgroundColor: open.dataset.errorBg!, color: open.dataset.errorText!,
    });
    await userEvent.click(body.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(body.queryByRole('dialog')).not.toBeInTheDocument());
    await expect(open).toHaveFocus();
    await userEvent.click(open);
    await userEvent.click(body.getByRole('button', { name: 'Confirm' }));
    await expect(body.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    await expect(body.getByRole('button', { name: 'Confirm' })).toBeDisabled();
    await userEvent.keyboard('{Escape}');
    await expect(canvas.getByTestId('open-state')).toHaveTextContent('open');
    await waitFor(() => expect(body.getByRole('dialog')).toBeVisible());
    await userEvent.click(body.getByRole('button', { name: 'Reject request' }));
    await waitFor(() => expect(body.getByRole('button', { name: 'Confirm' })).toBeEnabled());
    await waitFor(() => expect(body.getByRole('dialog')).toBeVisible());
    await userEvent.click(body.getByRole('button', { name: 'Reset request' }));
    await userEvent.click(body.getByRole('button', { name: 'Confirm' }));
    await userEvent.click(body.getByRole('button', { name: 'Resolve request' }));
    await waitFor(() => expect(body.queryByRole('dialog')).not.toBeInTheDocument());
    await expect(canvas.getByTestId('submit-status')).toHaveTextContent('saved');
    await userEvent.click(open);
    await expect(body.getByRole('button', { name: 'Cancel' })).toBeEnabled();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(body.queryByRole('dialog')).not.toBeInTheDocument());
  },
};
export const CustomLabels: StoryObj = {
  render: () => <ConfirmExample custom />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole('button', { name: 'Open confirmation' }));
    await expect(body.getByRole('button', { name: 'Yes' })).toBeEnabled();
    await userEvent.click(body.getByRole('button', { name: 'No' }));
    await waitFor(() => expect(body.queryByRole('dialog')).not.toBeInTheDocument());
  },
};
