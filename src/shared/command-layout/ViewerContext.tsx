import { createContext, useContext, type ReactElement, type ReactNode } from 'react';
import type { ViewerDefinition, WrapperDefinition, ViewerOptionsMap, WrapperOptionsMap } from './types';

export type ViewerRegistry = Partial<Record<ViewerDefinition['kind'], ReactElement>>;
export type WrapperRegistry = Partial<Record<WrapperDefinition['type'], ReactElement>>;

export const ViewerContext = createContext<(ViewerDefinition & { id?: string }) | null>(null);
export const WrapperContext = createContext<{ definition: WrapperDefinition; children: ReactNode } | null>(null);

/** Validate the kind before exposing its specifically typed options. */
export function useViewerOptions<Kind extends ViewerDefinition['kind']>(kind: Kind): ViewerOptionsMap[Kind] {
  const definition = useContext(ViewerContext);
  if (!definition || definition.kind !== kind) throw new Error(`Expected ${kind} viewer context`);
  return definition.options as ViewerOptionsMap[Kind];
}

export function useWrapper<Type extends WrapperDefinition['type']>(type: Type): { options: WrapperOptionsMap[Type]; children: ReactNode } {
  const context = useContext(WrapperContext);
  if (!context || context.definition.type !== type) throw new Error(`Expected ${type} wrapper context`);
  return {
    options: context.definition.options as WrapperOptionsMap[Type],
    children: context.children,
  };
}

export const LayoutRuntimeContext = createContext<{
  viewers: ViewerRegistry;
  wrappers: WrapperRegistry;
  suspenseFallback: ReactNode;
} | null>(null);

export function useLayoutRuntime() {
  const runtime = useContext(LayoutRuntimeContext);
  if (!runtime) throw new Error('LayoutRenderer requires a LayoutProvider');
  return runtime;
}
