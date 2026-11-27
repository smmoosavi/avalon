import { Box, Stack } from '@mui/material';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect} from 'storybook/test';
import { useState } from 'react';
import { useFn } from '@forminator/react-wire';

import { OpenButton, OpenIconButton } from '../open-button';
import { CloseButton, CloseIconButton } from '../close-button';
import { OpenControl, OpenWireLogic, useOpenWire } from '../open-wire';

function OpenCloseExample() {
  const open$ = useOpenWire();
  const [state, setState] = useState('closed');
  useFn(open$, 'opened', () => setState('opened'));
  useFn(open$, 'closed', () => setState('closed'));
  return <OpenControl open$={open$}><OpenWireLogic />
    <Stack spacing={2} sx={{ alignItems: 'flex-start' }}>
    <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
    <OpenButton>Open</OpenButton><CloseButton>Close</CloseButton>
    <OpenIconButton aria-label="Open icon">+</OpenIconButton><CloseIconButton aria-label="Close icon">−</CloseIconButton>
    </Stack>
    <Box component="output" sx={{ minHeight: 24 }}>{state}</Box>
    </Stack>
  </OpenControl>;
}
export default { title: 'Button/OpenButton' } satisfies Meta;
export const OpenAndClose: StoryObj = {
  render: () => <OpenCloseExample />,
  play: async ({ canvas, userEvent }) => {
    for (const name of ['Open', 'Close', 'Open icon', 'Close icon']) {
      await userEvent.click(canvas.getByRole('button', { name: new RegExp('^'+name+'$') }));
      await expect(canvas.getByRole('status')).toHaveTextContent(name.startsWith('Open') ? 'opened' : 'closed');
    }
  },
};
