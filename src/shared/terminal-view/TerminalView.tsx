import { styled } from '@mui/material';
import { green } from '@mui/material/colors';
import { useForkRef } from '@mui/material/utils';
import { type ComponentProps } from 'react';

import { dropProps } from '../styles';

export type Props = ComponentProps<typeof TerminalRoot> & { autoScroll?: boolean };

function followOutput(element: HTMLPreElement | null) {
  if (!element) return;
  const scrollToEnd = () => {
    element.scrollTop = element.scrollHeight;
  };
  scrollToEnd();
  const observer = new MutationObserver(scrollToEnd);
  observer.observe(element, { childList: true, characterData: true, subtree: true });
  return () => observer.disconnect();
}

export function TerminalView({ autoScroll, ref, ...props }: Props) {
  const terminalRef = useForkRef(ref, autoScroll ? followOutput : null);
  return <TerminalRoot {...props} ref={terminalRef} />;
}

const TerminalRoot = styled('pre', {
  name: 'TerminalView',
  ...dropProps('fillHeight', 'sx', 'as', 'theme', 'ownerState'),
})<{ fillHeight?: boolean }>(({ theme, fillHeight }) =>
  theme.unstable_sx({
    ...(fillHeight && { height: '100%', boxSizing: 'border-box', overflow: 'auto' }),
    maxWidth: '100%',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
    color: green[300],
    background: '#101d2d',
    ...theme.applyStyles('dark', {
      background: '#080f19',
      boxShadow: 'inset 0 0 0 1px ' + theme.palette.divider,
      color: '#a5dcbb',
    }),
    fontFamily: 'ui-monospace, "SFMono-Regular", Consolas, "Liberation Mono", monospace',
    fontSize: { xs: '0.8125rem', sm: '0.875rem' },
    lineHeight: 1.5,
    '& code': { fontFamily: 'inherit' },
    '&:focus-visible': { outline: '2px solid #85baff', outlineOffset: -2 },
    fontWeight: 'bold',
    marginTop: 0,
    marginBottom: 0,
    padding: { xs: 1, sm: 1.5 },
    borderRadius: 1,
  }),
);
