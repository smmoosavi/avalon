import { Box, Stack} from '@mui/material';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { useWireValue } from '@forminator/react-wire';
import { ModalControl, Modal } from '../modal';
import { OpenButton } from '../open-button';
import { CloseButton } from '../close-button';
import { OpenSubmitWireLogic } from '../open-submit';

import { useOpenWire } from '../open-wire';

function ModalExample({ disableClose = false, disableEscapeKeyDown = false, disableBackdropClick = false }) {
  const open$ = useOpenWire();
  const open = useWireValue(open$);
  return <ModalControl open$={open$}><OpenSubmitWireLogic />
    <Stack spacing={2} sx={{ alignItems: 'flex-start' }}><output data-testid="open-state">{open ? 'open' : 'closed'}</output><OpenButton>Open modal</OpenButton></Stack>
    <Modal aria-label="Options" disableClose={disableClose} disableEscapeKeyDown={disableEscapeKeyDown} disableBackdropClick={disableBackdropClick}>
      <Box sx={{ p: 3 }}><CloseButton>Close modal</CloseButton></Box>
    </Modal>
  </ModalControl>;
}
export default { title: 'Dialog/Modal' } satisfies Meta;
const modalPlay = (blocked: 'none' | 'escape' | 'backdrop' | 'both'): StoryObj['play'] => async ({ canvas, canvasElement, userEvent }) => {
  const body = within(canvasElement.ownerDocument.body);
  const open = canvas.getByRole('button', { name: 'Open modal' });
  await userEvent.click(open);
  await waitFor(() => expect(body.getByRole('dialog')).toBeVisible());
  await userEvent.keyboard('{Escape}');
  if (blocked === 'escape' || blocked === 'both') await expect(canvas.getByTestId('open-state')).toHaveTextContent('open');
  else {
    await waitFor(() => expect(body.queryByRole('dialog')).not.toBeInTheDocument());
    await userEvent.click(open);
  }
  // MUI recognizes clicks on the container surrounding the paper as backdrop clicks.
  await userEvent.click(body.getByRole('dialog').parentElement!);
  if (blocked === 'backdrop' || blocked === 'both') {
    await expect(canvas.getByTestId('open-state')).toHaveTextContent('open');
    await waitFor(() => expect(body.getByRole('dialog')).toBeVisible());
    await userEvent.click(body.getByRole('button', { name: 'Close modal' }));
  }
  await waitFor(() => expect(body.queryByRole('dialog')).not.toBeInTheDocument());
};
export const EscapeAndBackdrop: StoryObj = { render: () => <ModalExample />, play: modalPlay('none') };
export const EscapeDisabled: StoryObj = { render: () => <ModalExample disableEscapeKeyDown />, play: modalPlay('escape') };
export const BackdropDisabled: StoryObj = { render: () => <ModalExample disableBackdropClick />, play: modalPlay('backdrop') };
export const CloseDisabled: StoryObj = { render: () => <ModalExample disableClose />, play: modalPlay('both') };
