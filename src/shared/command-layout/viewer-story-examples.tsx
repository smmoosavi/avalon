import { Box } from '@mui/material';
import { createContext, use, useContext } from 'react';

import { StoryLayoutJson } from './story-layout-json';
import { LayoutRenderer } from './Layout';
import { LayoutProvider } from './LayoutRuntime';
import { useViewerOptions, useWrapper, type ViewerRegistry, type WrapperRegistry } from './ViewerContext';
import { Filler } from './story-examples';
import type { Layout } from './types';

declare module './types' {
  interface ViewerOptionsMap {
    sampleList: { items: string[] };
    sampleError: { message: string };
    sampleAsync: { title: string };
  }
  interface WrapperOptionsMap {
    sampleFrame: { label: string };
  }
}

function ListViewer({ children }: { children: React.ReactNode }) {
  return <Box component="ul" sx={{ m: 0, p: 2, pl: 4 }}>{children}</Box>;
}
function FancyItems() {
  const { items } = useViewerOptions('sampleList');
  return items.map((item) => <Box component="li" key={item} sx={{ fontWeight: 600 }}>{item}</Box>);
}
function SampleFrame() {
  const { options, children } = useWrapper('sampleFrame');
  return <Box aria-label={options.label} sx={{ width: '100%', height: '100%', minWidth: 0, minHeight: 0,
    border: '2px solid', borderColor: 'primary.main', overflow: 'hidden' }}>{children}</Box>;
}
function BrokenViewer(): never {
  const { message } = useViewerOptions('sampleError');
  throw new Error(message);
}
export const PendingContext = createContext<Promise<string> | null>(null);
function AsyncViewer() {
  const { title } = useViewerOptions('sampleAsync');
  const pending = useContext(PendingContext);
  if (!pending) throw new Error('Missing fixture promise');
  const content = use(pending);
  return <Box>{title}: {content}</Box>;
}

// Elements are constructed once. Props and nested elements are preserved by the registry.
export const viewers: ViewerRegistry = {
  filler: <Filler suffix=" · preset" />,
  sampleList: <ListViewer><FancyItems /></ListViewer>,
  sampleError: <BrokenViewer />,
  sampleAsync: <AsyncViewer />,
};
const wrappers: WrapperRegistry = { sampleFrame: <SampleFrame /> };
export function Canvas({ layout }: { layout: Layout }) {
  return <StoryLayoutJson layout={layout}><Box sx={{ width: '100%', height: 480 }}>
    <LayoutProvider viewers={viewers} wrappers={wrappers}><LayoutRenderer layout={layout} /></LayoutProvider>
  </Box></StoryLayoutJson>;
}
