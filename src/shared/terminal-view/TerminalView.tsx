import { styled } from '@mui/material';
import { green } from '@mui/material/colors';
import { type ComponentProps } from 'react';

export type Props = ComponentProps<typeof TerminalView>;
export const TerminalView = styled('pre', { name: 'TerminalView' })(({ theme }) =>
  theme.unstable_sx({
    maxWidth: '100%',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
    background: '#000',
    color: green[300],
    fontWeight: 'bold',
    marginTop: 0,
    marginBottom: 0,
    padding: 1,
    borderRadius: 1,
  }),
);
