import { styled } from '@mui/material';
import { green } from '@mui/material/colors';
import { type ComponentProps } from 'react';

import { dropProps } from '../styles';

export type Props = ComponentProps<typeof TerminalView>;
export const TerminalView = styled('pre', {
  name: 'TerminalView',
  ...dropProps('fillHeight', 'sx', 'as', 'theme', 'ownerState'),
})<{ fillHeight?: boolean }>(({ theme, fillHeight }) =>
  theme.unstable_sx({
    ...(fillHeight && { height: '100%', boxSizing: 'border-box', overflow: 'auto' }),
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
