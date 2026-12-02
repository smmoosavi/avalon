import { useWire, useWireValue } from '@forminator/react-wire';
import { Box, Tab, Tabs } from '@mui/material';
import { useEffect, useId, type ReactNode } from 'react';

import { bounded, LayoutBoundary, ViewerRenderer, WrapperRenderer } from './LayoutRuntime';
import type { Layout, GridLayout, LayoutSize, StackLayout, TabsLayout } from './types';

const cell = { minWidth: 0, minHeight: 0, overflow: 'auto' } as const;

// Percentages use the axis remaining after gaps. fr tracks never have intrinsic minima.
function tracks(sizes: LayoutSize[], gap: number) {
  const gaps = Math.max(0, sizes.length - 1) * gap;
  const totalWeight = sizes.reduce((sum, size) => sum + (size.endsWith('fr') ? Number.parseFloat(size) : 0), 0);
  // Grid treats totals below 1 as partial fill; our weights always share all remaining space.
  const weightScale = totalWeight > 0 && totalWeight < 1 ? 1 / totalWeight : 1;
  return sizes.map((size) => {
    if (size.endsWith('fr')) return `minmax(0, ${Number.parseFloat(size) * weightScale}fr)`;
    if (size.endsWith('%')) return `calc((100% - ${gaps}px) * ${Number.parseFloat(size) / 100})`;
    return size;
  }).join(' ');
}

export function LayoutStack({ layout }: { layout: StackLayout }) {
  const gap = layout.options.gap ?? 8;
  const horizontal = layout.options.direction === 'horizontal';
  return (
    <Box sx={{ ...bounded, display: 'grid', gap: `${gap}px`,
      gridTemplateColumns: horizontal ? tracks(layout.items.map((item) => item.size), gap) : 'minmax(0, 1fr)',
      gridTemplateRows: horizontal ? 'minmax(0, 1fr)' : tracks(layout.items.map((item) => item.size), gap),
    }}>
      {layout.items.map((item) => <Box key={item.content.id} sx={cell}><LayoutRenderer layout={item.content} /></Box>)}
    </Box>
  );
}

export function LayoutGrid({ layout }: { layout: GridLayout }) {
  const gap = layout.options.gap ?? 8;
  return (
    <Box sx={{ ...bounded, display: 'grid', gap: `${gap}px`,
      gridTemplateColumns: tracks(layout.options.columns, gap), gridTemplateRows: tracks(layout.options.rows, gap),
    }}>
      {layout.items.map((item) => (
        <Box key={item.content.id} sx={{ ...cell, gridColumn: `${item.column} / span ${item.columnSpan ?? 1}`,
          gridRow: `${item.row} / span ${item.rowSpan ?? 1}` }}>
          <LayoutRenderer layout={item.content} />
        </Box>
      ))}
    </Box>
  );
}

export function LayoutTabs({ layout }: { layout: TabsLayout }) {
  const selection$ = useWire<string | null>(null, null);
  const selectedId = useWireValue(selection$);
  const selected = layout.items.find((item) => item.id === selectedId)?.id ?? layout.items[0]?.id;
  useEffect(() => {
    if (selectedId !== (selected ?? null)) selection$.setValue(selected ?? null);
  }, [selected, selectedId, selection$]);
  const prefix = useId();
  const vertical = layout.options.orientation === 'vertical';
  return (
    <Box sx={{ ...bounded, display: 'flex', flexDirection: vertical ? 'row' : 'column' }}>
      <Tabs aria-label={layout.options.label} orientation={layout.options.orientation} value={selected ?? false}
        variant="scrollable" onChange={(_, id: string) => selection$.setValue(id)}
        sx={{ flexShrink: 0, maxWidth: '100%', ...(vertical ? { maxHeight: '100%', maxWidth: '40%' } : {}) }}>
        {layout.items.map((item) => (
          <Tab key={item.id} value={item.id} label={item.label} wrapped={vertical}
            sx={vertical ? { minWidth: 0, maxWidth: '100%', width: '100%', overflowWrap: 'anywhere' } : undefined}
            id={`${prefix}-tab-${encodeURIComponent(item.id)}`}
            aria-controls={`${prefix}-panel-${encodeURIComponent(item.id)}`} />
        ))}
      </Tabs>
      <Box sx={{ ...cell, flex: 1, position: 'relative', overflow: 'hidden' }}>
        {layout.items.map((item) => (
          <Box key={item.id} role="tabpanel" id={`${prefix}-panel-${encodeURIComponent(item.id)}`}
            aria-labelledby={`${prefix}-tab-${encodeURIComponent(item.id)}`} hidden={item.id !== selected} tabIndex={0}
            sx={{ ...bounded, display: item.id === selected ? 'block' : 'none' }}>
            <LayoutRenderer layout={item.content} />
          </Box>
        ))}
      </Box>
    </Box>
  );
}

function LayoutContent({ layout }: { layout: Layout }) {
  switch (layout.type) {
    case 'viewer': return <ViewerRenderer definition={layout} />;
    case 'stack': return <LayoutStack layout={layout} />;
    case 'grid': return <LayoutGrid layout={layout} />;
    case 'tabs': return <LayoutTabs layout={layout} />;
  }
}

export function LayoutRenderer({ layout }: { layout: Layout }) {
  const content = (layout.wrap ?? []).reduceRight<ReactNode>((children, definition, index) => (
    <WrapperRenderer key={definition.type + index} definition={definition}>{children}</WrapperRenderer>
  ), <LayoutContent key={layout.id} layout={layout} />);
  return <Box key={layout.id} data-layout-id={layout.id} sx={bounded}>
    <LayoutBoundary identity={layout}>{content}</LayoutBoundary>
  </Box>;
}
