import { useWire, useWireValue } from '@forminator/react-wire';
import { Box, Tab, Tabs } from '@mui/material';
import { useEffect, useId, type ReactNode } from 'react';

import { bounded } from './LayoutRuntime';

export function TabLayout<T extends { id: string; label: ReactNode }>({ items, orientation, label, renderPanel }: {
  items: readonly T[];
  orientation: 'horizontal' | 'vertical';
  label: string;
  renderPanel(item: T, active: boolean): ReactNode;
}) {
  const selection$ = useWire<string | null>(null, null);
  const selectedId = useWireValue(selection$);
  const selected = items.find((item) => item.id === selectedId)?.id ?? items[0]?.id;
  useEffect(() => {
    if (selectedId !== (selected ?? null)) selection$.setValue(selected ?? null);
  }, [selected, selectedId, selection$]);
  const prefix = useId();
  const vertical = orientation === 'vertical';
  return (
    <Box sx={{ ...bounded, display: 'flex', flexDirection: vertical ? 'row' : 'column' }}>
      <Tabs aria-label={label} orientation={orientation} value={selected ?? false}
        variant="scrollable" onChange={(_, id: string) => selection$.setValue(id)}
        sx={{ flexShrink: 0, maxWidth: '100%', ...(vertical ? { maxHeight: '100%', maxWidth: '40%' } : {}) }}>
        {items.map((item) => (
          <Tab key={item.id} value={item.id} label={item.label} wrapped={vertical}
            sx={vertical ? { minWidth: 0, maxWidth: '100%', width: '100%', overflowWrap: 'anywhere' } : undefined}
            id={`${prefix}-tab-${encodeURIComponent(item.id)}`}
            aria-controls={`${prefix}-panel-${encodeURIComponent(item.id)}`} />
        ))}
      </Tabs>
      <Box sx={{ minWidth: 0, minHeight: 0, flex: 1, position: 'relative', overflow: 'hidden' }}>
        {items.map((item) => (
          <Box key={item.id} role="tabpanel" id={`${prefix}-panel-${encodeURIComponent(item.id)}`}
            aria-labelledby={`${prefix}-tab-${encodeURIComponent(item.id)}`} hidden={item.id !== selected} tabIndex={0}
            sx={{ ...bounded, display: item.id === selected ? 'block' : 'none' }}>
            {renderPanel(item, item.id === selected)}
          </Box>
        ))}
      </Box>
    </Box>
  );
}
