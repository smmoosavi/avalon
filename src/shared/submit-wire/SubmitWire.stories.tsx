import { Box, Button, Stack} from '@mui/material';
import { useFn, useWireValue } from '@forminator/react-wire';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState} from 'react';
import { expect, waitFor } from 'storybook/test';
import { useOpenWire } from '../open-wire';
import { useSubmitWire, useSubmit, SubmitControl, useSubmitWireContext, type SubmitWire } from '../submit-wire';
import { defer } from '../defer';
import { DirtyControl, useIsDirty} from '../dirty-control';
import { DirtyOnSubmitting, OpenSubmitWireLogic, CloseOnSuccess } from '../open-submit';

function SubmitHandler({ promise, wire }: { promise: Promise<void>; wire?: SubmitWire }) {
  useSubmit(useSubmitWireContext(wire), () => promise);
  return null;
}
function WireExample({ throughContext = false }: { throughContext?: boolean }) {
  const open$ = useOpenWire();
  const submit$ = useSubmitWire();
  const [request, setRequest] = useState(() => defer());
  const [closed, setClosed] = useState(0);
  useFn(open$, 'closed', () => setClosed(n => n + 1));
  const [events, setEvents] = useState<string[]>([]);
  useFn(submit$, 'beforeSubmit', () => setEvents(e => [...e, 'before']));
  useFn(submit$, 'success', () => setEvents(e => [...e, 'success']));
  useFn(submit$, 'error', () => setEvents(e => [...e, 'error']));
  useFn(submit$, 'afterSubmit', () => setEvents(e => [...e, 'after']));
  return <DirtyControl>
    <SubmitControl submit$={submit$}><SubmitHandler promise={request.promise} wire={throughContext ? undefined : submit$} /></SubmitControl>
    <OpenSubmitWireLogic open$={open$} submit$={submit$} noCloseOnSubmitting />
    <CloseOnSuccess open$={open$} submit$={submit$} />
    <DirtyOnSubmitting submit$={submit$} />
    <Stack spacing={2} sx={{ alignItems: 'flex-start' }}>
    <Box sx={{ display: 'grid', gridTemplateColumns: '8rem minmax(0, 1fr)', gap: 1, minHeight: 152, width: 'min(100%, 32rem)' }}>
    <span>Changes</span><DirtyStatus name="pending" />
    <span>Dialog</span><output data-testid="open">{useWireValue(open$) ? 'open' : 'closed'}</output>
    <span>Submission</span><output data-testid="loading">{useWireValue(submit$) ? 'busy' : 'idle'}</output>
    <span>Times closed</span><output data-testid="closed-count">{closed}</output>
    <span>Events</span><output data-testid="events" style={{ overflowWrap: 'anywhere' }}>{events.join(',') || 'None'}</output>
    </Box>
    <Stack direction="row" spacing={1.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
    <Button onClick={() => open$.fns.toggle()}>Toggle</Button>
    <Button onClick={() => open$.fns.close()}>Close</Button>
    <Button onClick={() => submit$.fns.submit()}>Submit</Button>
    </Stack>
    <Stack direction="row" spacing={1.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
    <Button onClick={() => request.resolve()}>Resolve</Button>
    <Button onClick={() => request.reject(new Error('expected'))}>Reject</Button>
    <Button onClick={() => { setRequest(defer()); setEvents([]); }}>Reset</Button>
    </Stack>
    </Stack>
  </DirtyControl>;
}
function DirtyStatus({ name }: { name: string }) { return <output data-testid={name}>{useIsDirty() ? 'dirty' : 'clean'}</output>; }
export default { title: 'Wire/SubmitWire' } satisfies Meta;
const submitLifecycle: StoryObj['play'] = async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByText('Toggle'));
  await expect(canvas.getByTestId('open')).toHaveTextContent('open');
  // These buttons dispatch directly: useSubmit must own loading without a SubmitButton.
  await userEvent.click(canvas.getByText('Submit'));
  await expect(canvas.getByTestId('loading')).toHaveTextContent('busy');
  await expect(canvas.getByTestId('pending')).toHaveTextContent('dirty');
  await userEvent.click(canvas.getByText('Close'));
  await expect(canvas.getByTestId('open')).toHaveTextContent('open');
  await userEvent.click(canvas.getByText('Reject'));
  await waitFor(() => expect(canvas.getByTestId('events')).toHaveTextContent('before,error,after'));
  await expect(canvas.getByTestId('loading')).toHaveTextContent('idle');
  await expect(canvas.getByTestId('pending')).toHaveTextContent('clean');
  await expect(canvas.getByTestId('open')).toHaveTextContent('open');
  await userEvent.click(canvas.getByText('Reset'));
  await userEvent.click(canvas.getByText('Submit'));
  await expect(canvas.getByTestId('loading')).toHaveTextContent('busy');
  await userEvent.click(canvas.getByText('Resolve'));
  await waitFor(() => expect(canvas.getByTestId('events')).toHaveTextContent('before,success,after'));
  await expect(canvas.getByTestId('loading')).toHaveTextContent('idle');
  await expect(canvas.getByTestId('pending')).toHaveTextContent('clean');
  await expect(canvas.getByTestId('open')).toHaveTextContent('closed');
  await expect(canvas.getByTestId('closed-count')).toHaveTextContent(/^1$/);
};
export const SubmitLifecycleWithoutSubmitButton: StoryObj = { render: () => <WireExample />, play: submitLifecycle };
export const ContextSubmitLifecycleWithoutSubmitButton: StoryObj = { render: () => <WireExample throughContext />, play: submitLifecycle };
