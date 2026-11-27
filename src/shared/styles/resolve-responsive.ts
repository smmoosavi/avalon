import { type Theme } from '@mui/material/styles';
import { type ResponsiveStyleValue } from '@mui/system';
import { resolveBreakpointValues } from '@mui/system/breakpoints';

/** Resolves the current viewport value; does not subscribe to breakpoint changes. */
export function resolveResponsive<T extends {}>(
  value: ResponsiveStyleValue<T> | undefined,
  theme: Theme,
): T | undefined {
  if (value === undefined || typeof value !== 'object') return value;

  const valuesByBreakpoint = resolveBreakpointValues<T>({
    values: value,
    breakpoints: theme.breakpoints.values,
  });
  let resolved: T | undefined;
  for (const key of theme.breakpoints.keys) {
    const breakpointValue = (valuesByBreakpoint as Record<string, T>)[key];
    if (breakpointValue == null) continue;
    if (window.matchMedia(theme.breakpoints.up(key).replace(/^@media\s*/, '')).matches) resolved = breakpointValue;
  }
  return resolved;
}
