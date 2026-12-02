import { Box, Button } from '@mui/material';
import { useState } from 'react';

import { StoryLayoutJson } from './story-layout-json';
import { LayoutRenderer } from './Layout';
import { LayoutProvider } from './LayoutRuntime';
import { useViewerOptions, type ViewerRegistry } from './ViewerContext';
import type { Layout, ViewerLayout } from './types';

export const viewer = (id: string, title?: string): ViewerLayout => ({
  type: 'viewer', id, kind: 'filler', options: { name: id, ...(title === undefined ? {} : { title }) },
  wrap: [{ type: 'panel' }],
});
const panelColors = [
  { accent: '#2563eb', surface: '#f4f7ff', border: '#dbe5fb' },
  { accent: '#7c3aed', surface: '#f8f5ff', border: '#e8defa' },
  { accent: '#047857', surface: '#f2faf7', border: '#d4ebe2' },
];
export function Filler({ suffix = '' }: { suffix?: string }) {
  const { name: id, title } = useViewerOptions('filler');
  const [count, setCount] = useState(0);
  const color = panelColors[id.charCodeAt(0) % panelColors.length];
  return <Box sx={{ height: '100%', minHeight: 80, bgcolor: color.surface,
    border: '1px solid', borderColor: color.border, borderRadius: 1.5,
    color: '#334155' }}>
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.5, height: 40,
      borderBottom: '1px solid', borderColor: color.border, borderRadius: '5px 5px 0 0', bgcolor: 'rgba(255,255,255,0.7)' }}>
      <Box sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: color.accent, flexShrink: 0 }} />
      <Box title={title ?? id} sx={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis',
        fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap' }}>{title ?? id}{suffix}</Box>
    </Box>
    <Box sx={{ p: 1.5 }}>
      <Button size="small" onClick={() => setCount(count + 1)} sx={{
        color: color.accent, bgcolor: '#fff', borderColor: color.border,
        fontSize: 12, fontWeight: 500, fontVariantNumeric: 'tabular-nums',
        '&:hover': { borderColor: color.accent, bgcolor: '#fff' },
      }}>{id} count {count}</Button>
      {id === 'overflow' && <Box data-testid="large-content" sx={{ width: 1400, height: 1000, mt: 1.5,
        fontFamily: 'monospace', fontSize: 12 }}>Large terminal-like content</Box>}
    </Box>
  </Box>;
}
export const storyViewers: ViewerRegistry = { filler: <Filler /> };

export function Example({ layout }: { layout: Layout }) {
  return <StoryLayoutJson layout={layout}><Box sx={{ width: '100%', p: 2, bgcolor: '#f8fafc',
    border: '1px solid #e2e8f0', borderRadius: 2.5 }}>
    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 2 }}>
      <Box>
        <Box sx={{ color: '#0f172a', fontSize: 14, fontWeight: 600 }}>Command workspace</Box>
        <Box sx={{ color: '#64748b', fontSize: 12, mt: .25 }}>Sample panels · interactive preview</Box>
      </Box>
      <Box sx={{ px: 1, py: .5, border: '1px solid #e2e8f0', borderRadius: 1,
        bgcolor: '#fff', color: '#64748b', fontSize: 11, textTransform: 'capitalize' }}>{layout.type}</Box>
    </Box>
    <Box data-testid="bounds" sx={{ width: '100%', height: 480 }}>
      <LayoutProvider viewers={storyViewers}><LayoutRenderer layout={layout} /></LayoutProvider>
    </Box>
  </Box></StoryLayoutJson>;
}
