import { useWireValue } from '@forminator/react-wire';
import { Button, DialogContent, DialogContentText, DialogTitle, Dialog as MuiDialog } from '@mui/material';
import type { Meta, StoryFn } from '@storybook/react-vite';
import { useCallback } from 'react';

import { OpenControl } from './OpenControl';
import { type OpenWire } from './OpenWire';
import { useOpenWireContext } from './OpenWireContext';
import { OpenWireLogic } from './OpenWireLogic';
import { useOpenWire } from './useOpenWire';

const SampleDialog = (props: { open$?: OpenWire }) => {
  const open$ = useOpenWireContext(props.open$);
  const onClose = useCallback(() => {
    open$.fns.close();
  }, [open$]);
  const open = useWireValue(open$);
  return (
    <MuiDialog open={open} onClose={onClose} fullWidth>
      <DialogTitle>sample</DialogTitle>
      <DialogContent>
        <DialogContentText>sample content</DialogContentText>
      </DialogContent>
    </MuiDialog>
  );
};

const SampleButton = (props: { open$?: OpenWire }) => {
  const open$ = useOpenWireContext(props.open$);

  const onOpen = useCallback(() => {
    open$.fns.open();
  }, [open$]);
  return (
    <Button variant="outlined" color="primary" onClick={onOpen}>
      open
    </Button>
  );
};

export default {
  title: 'Wire/OpenWire',
  decorators: [],
} as Meta;

export const Dialog: StoryFn = () => {
  const open$ = useOpenWire();
  return (
    <div>
      <OpenWireLogic open$={open$} />

      <SampleButton open$={open$} />

      <SampleDialog open$={open$} />
    </div>
  );
};
export const DialogWithControl: StoryFn = () => {
  return (
    <OpenControl>
      <OpenWireLogic />

      <SampleButton />

      <SampleDialog />
    </OpenControl>
  );
};

export const DialogWithControlWithInitial: StoryFn = () => {
  return (
    <OpenControl initialValue={true}>
      <OpenWireLogic />

      <SampleButton />

      <SampleDialog />
    </OpenControl>
  );
};
