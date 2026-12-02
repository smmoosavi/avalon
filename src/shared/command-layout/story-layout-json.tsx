import { Box } from '@mui/material';
import type { ReactNode } from 'react';
import { JsonViewer, type JsonValue } from '../json-viewer';
import type { Layout } from './types';

/** Story-only companion: always show the exact definition currently being rendered. */
export function StoryLayoutJson({ layout, children }: { layout: Layout; children: ReactNode }) {
  return <Box sx={{ width: '100%', maxWidth: 1400, display: 'grid', alignItems: 'start', gap: 2,
    gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 2fr) minmax(280px, 1fr)' } }}>
    <Box sx={{ minWidth: 0 }}>{children}</Box>
    <Box component="aside" sx={{ minWidth: 0 }}>
      <Box sx={{ mb: 1, fontSize: 13, fontWeight: 600, color: 'text.secondary' }}>Layout JSON</Box>
      <Box sx={{ height: 480, minHeight: 0, '& > pre': { height: '100%', maxHeight: '100%' } }}>
        <JsonViewer aria-label="Layout JSON" value={layout as unknown as JsonValue} />
      </Box>
    </Box>
  </Box>;
}
