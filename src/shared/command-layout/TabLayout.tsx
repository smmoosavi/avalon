import { useWire, useWireValue } from '@forminator/react-wire';
import { Box, Tab, Tabs, useTheme } from '@mui/material';
import { useEffect, useId, type ReactNode } from 'react';

import { bounded } from './LayoutRuntime';

export function TabLayout<T extends { id: string; label: ReactNode }>({ items, orientation, label, renderPanel, stackOnMobile }: {
  items: readonly T[];
  orientation: 'horizontal' | 'vertical';
  label: string;
  stackOnMobile?: boolean;
  renderPanel(item: T, active: boolean): ReactNode;
}) {
  const theme = useTheme();
  const selection$ = useWire<string | null>(null, null);
  const selectedId = useWireValue(selection$);
  const selected = items.find((item) => item.id === selectedId)?.id ?? items[0]?.id;
  useEffect(() => {
    if (selectedId !== (selected ?? null)) selection$.setValue(selected ?? null);
  }, [selected, selectedId, selection$]);
  const prefix = useId();
  const vertical = orientation === 'vertical';
  const stacked = vertical && stackOnMobile;
  return (
    <Box sx={{ ...bounded, display: 'flex', flexDirection: stacked ? { xs: 'column', sm: 'row' } : vertical ? 'row' : 'column' }}>
      <Tabs aria-label={label} orientation={orientation} value={selected ?? false}
        variant="scrollable" allowScrollButtonsMobile={stacked} onChange={(_, id: string) => selection$.setValue(id)}
        sx={{
          flexShrink: 0, minHeight: 0, bgcolor: '#f7f9fc',
          width: stacked ? { xs: '100%', sm: '32%' } : undefined,
          maxWidth: vertical ? (stacked ? { xs: '100%', sm: '40%' } : '40%') : '100%',
          maxHeight: stacked ? { xs: '34%', sm: '100%' } : '100%',
          boxShadow: theme => 'inset 0 -1px ' + theme.palette.divider,
          ...(stacked && { '& .MuiTabs-scrollButtons': { height: 26, bgcolor: theme.palette.mode === 'dark' ? 'background.paper' : '#eaf0f8' } }),
          ...(vertical && { '& .MuiTabs-indicator': { left: 0 } }),
          ...theme.applyStyles('dark', {
            bgcolor: 'background.default',
          }),
        }}>
        {items.map((item) => (
          <Tab key={item.id} value={item.id} label={item.label} wrapped={vertical}
            sx={{
              minWidth: 0, minHeight: 40, px: 1.5, py: 1, fontSize: '0.875rem', lineHeight: 1.4,
              ...(vertical && { maxWidth: '100%', width: '100%', overflowWrap: 'anywhere' }),
              '&.Mui-selected': {
                bgcolor: '#e2edff', color: 'primary.dark',
                ...theme.applyStyles('dark', { bgcolor: 'action.selected', color: 'primary.light' }),
              },
              '&:hover:not(.Mui-selected)': { bgcolor: 'action.hover' },
              '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -3 },
            }}
            id={`${prefix}-tab-${encodeURIComponent(item.id)}`}
            aria-controls={`${prefix}-panel-${encodeURIComponent(item.id)}`} />
        ))}
      </Tabs>
      <Box sx={{ minWidth: 0, minHeight: 0, flex: 1, position: 'relative', overflow: 'hidden' }}>
        {items.map((item) => (
          <Box key={item.id} role="tabpanel" id={`${prefix}-panel-${encodeURIComponent(item.id)}`}
            aria-labelledby={`${prefix}-tab-${encodeURIComponent(item.id)}`} hidden={item.id !== selected} tabIndex={0}
            sx={{ ...bounded, '&:focus-visible': { outlineOffset: -2 }, display: item.id === selected ? 'block' : 'none' }}>
            {renderPanel(item, item.id === selected)}
          </Box>
        ))}
      </Box>
    </Box>
  );
}
