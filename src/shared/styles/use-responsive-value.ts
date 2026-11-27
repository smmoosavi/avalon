import { useTheme } from '@mui/material/styles';
import { type ResponsiveStyleValue } from '@mui/system';
import { resolveBreakpointValues } from '@mui/system/breakpoints';

import { useBreakpoint } from './use-breakpoint';

/** Resolves a responsive value and rerenders when a theme breakpoint changes. */
export function useResponsiveValue<T extends {}>(value: ResponsiveStyleValue<T> | undefined): T | undefined {
  const theme = useTheme();
  const breakpoint = useBreakpoint();

  if (value === undefined || typeof value !== 'object') return value;

  const valuesByBreakpoint = resolveBreakpointValues<T>({
    values: value,
    breakpoints: theme.breakpoints.values,
  });
  let resolved: T | undefined;
  for (const key of theme.breakpoints.keys) {
    const breakpointValue = (valuesByBreakpoint as Record<string, T>)[key];
    if (breakpointValue != null) resolved = breakpointValue;
    if (key === breakpoint) break;
  }
  return resolved;
}
