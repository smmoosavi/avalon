import { Box, Button, styled } from '@mui/material';
import { green } from '@mui/material/colors';
import { useForkRef } from '@mui/material/utils';
import { type ComponentProps, useLayoutEffect, useRef, useState } from 'react';

import { dropProps } from '../styles';

export type Props = ComponentProps<typeof TerminalRoot> & { autoScroll?: boolean };

function scrollToEnd(element: HTMLPreElement) {
  element.scrollTop = element.scrollHeight;
}

export function TerminalView({ autoScroll, fillHeight, ref, ...props }: Props) {
  const terminal = useRef<HTMLPreElement>(null);
  const terminalRef = useForkRef(ref, terminal);
  const [paused, setPaused] = useState(false);

  useLayoutEffect(() => {
    const element = terminal.current;
    if (!autoScroll || !element) return;

    let following = true;
    const onScroll = () => {
      following = element.scrollHeight - element.clientHeight - element.scrollTop <= 1;
      setPaused(!following);
    };
    scrollToEnd(element);
    onScroll();
    const observer = new MutationObserver(() => {
      if (following) scrollToEnd(element);
      else onScroll();
    });
    observer.observe(element, { childList: true, characterData: true, subtree: true });
    element.addEventListener('scroll', onScroll);
    return () => {
      observer.disconnect();
      element.removeEventListener('scroll', onScroll);
    };
  }, [autoScroll]);

  const output = <TerminalRoot {...props} fillHeight={fillHeight} ref={terminalRef} />;
  if (!autoScroll) return output;

  return (
    <Box sx={{ position: 'relative', height: fillHeight ? '100%' : undefined, minHeight: 0 }}>
      {output}
      {paused && (
        <Button
          variant="contained"
          size="small"
          sx={{ position: 'absolute', bottom: 8, right: 16 }}
          onClick={() => terminal.current && scrollToEnd(terminal.current)}
        >
          ↓ Scroll to end
        </Button>
      )}
    </Box>
  );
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
