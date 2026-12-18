import { Box } from '@mui/material';
import { Component, Suspense, type ReactNode } from 'react';
import { LayoutRuntimeContext, ViewerContext, WrapperContext, useLayoutRuntime, useWrapper,
  type ViewerRegistry, type WrapperRegistry } from './ViewerContext';
import type { ViewerDefinition, WrapperDefinition } from './types';

export const bounded = { minWidth: 0, minHeight: 0, width: '100%', height: '100%', overflow: 'hidden' } as const;

export function LayoutPanel() {
  const { children } = useWrapper('panel');
  return <Box data-layout-wrapper="panel" sx={{ ...bounded, overflow: 'auto' }}>{children}</Box>;
}

export function WithTitle() {
  const { options, children } = useWrapper('withTitle');
  return <Box data-layout-wrapper="withTitle" sx={{ ...bounded, display: 'flex', flexDirection: 'column' }}>
    <Box role="heading" aria-level={2} title={options.title} sx={{ px: 1.5, py: 1, flexShrink: 0,
      fontWeight: 700, fontSize: 14, borderBottom: 1, borderColor: 'divider',
      whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{options.title}</Box>
    <Box sx={{ ...bounded, height: 'auto', flex: 1 }}>{children}</Box>
  </Box>;
}

const defaultWrappers: WrapperRegistry = { panel: <LayoutPanel />, withTitle: <WithTitle /> };

export function LayoutProvider({ viewers, wrappers, suspenseFallback = null, children }: {
  viewers: ViewerRegistry;
  wrappers?: WrapperRegistry;
  /** Defaults to no indicator, avoiding flashes for quickly resolved content. */
  suspenseFallback?: ReactNode;
  children: ReactNode;
}) {
  return <LayoutRuntimeContext value={{ viewers, wrappers: { ...defaultWrappers, ...wrappers }, suspenseFallback }}>
    {children}
  </LayoutRuntimeContext>;
}

function MissingContent({ category, name }: { category: string; name: string }) {
  return <Box role="alert" sx={{ p: 1.5, fontSize: 13 }}>Unknown {category}: {name}</Box>;
}

export function ViewerRenderer({ definition }: { definition: ViewerDefinition }) {
  const { viewers } = useLayoutRuntime();
  const element = Object.hasOwn(viewers, definition.kind) ? viewers[definition.kind] : undefined;
  return element
    ? <ViewerContext key={definition.kind} value={definition}>{element}</ViewerContext>
    : <MissingContent category="viewer" name={definition.kind} />;
}

export function WrapperRenderer({ definition, children }: { definition: WrapperDefinition; children: ReactNode }) {
  const { wrappers } = useLayoutRuntime();
  const element = Object.hasOwn(wrappers, definition.type) ? wrappers[definition.type] : undefined;
  return element
    ? <WrapperContext value={{ definition, children }}>{element}</WrapperContext>
    : <MissingContent category="wrapper" name={definition.type} />;
}

/** Each node contains render errors and suspension independently of its siblings. */
class LayoutErrorBoundary extends Component<{ identity: unknown; children: ReactNode }, { identity: unknown; failed: boolean }> {
  state = { identity: this.props.identity, failed: false };
  static getDerivedStateFromProps(props: { identity: unknown }, state: { identity: unknown }) {
    return props.identity !== state.identity ? { identity: props.identity, failed: false } : null;
  }
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed
      ? <Box role="alert" sx={{ p: 1.5, fontSize: 13 }}>Unable to display this view.</Box>
      : this.props.children;
  }
}

export function LayoutBoundary({ identity, children }: { identity: unknown; children: ReactNode }) {
  const { suspenseFallback } = useLayoutRuntime();
  return <LayoutErrorBoundary identity={identity}>
    <Suspense fallback={suspenseFallback}>{children}</Suspense>
  </LayoutErrorBoundary>;
}
