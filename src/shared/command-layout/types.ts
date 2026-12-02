/** Nonnegative pixels/percentages, or positive fractional weights. */
export type LayoutSize = `${number}px` | `${number}%` | `${number}fr`;

/** Extend through module augmentation to register additional serializable option shapes. */
export interface ViewerOptionsMap {
  command: { commandId: string };
  filler: { name: string; title?: string };
}

export interface WrapperOptionsMap {
  panel: undefined;
  withTitle: { title: string };
}

type Definition<Map> = {
  [Kind in keyof Map & string]: { kind: Kind; options: Map[Kind] }
}[keyof Map & string];

export type ViewerDefinition = Definition<ViewerOptionsMap>;
export type WrapperDefinition = {
  [Type in keyof WrapperOptionsMap & string]: { type: Type } &
    (WrapperOptionsMap[Type] extends undefined ? { options?: never } : { options: WrapperOptionsMap[Type] })
}[keyof WrapperOptionsMap & string];

interface LayoutNode {
  id: string;
  /** First entry is outermost. Wrappers have exactly one child. */
  wrap?: WrapperDefinition[];
}

export type ViewerLayout = LayoutNode & { type: 'viewer' } & ViewerDefinition;

export interface StackLayout extends LayoutNode {
  type: 'stack';
  options: {
    direction: 'horizontal' | 'vertical';
    /** Pixels, independent of theme spacing. Defaults to 8. */
    gap?: number;
  };
  items: { size: LayoutSize; content: Layout }[];
}

export interface GridLayout extends LayoutNode {
  type: 'grid';
  options: {
    gap?: number;
    columns: LayoutSize[];
    rows: LayoutSize[];
  };
  items: {
    /** One-based track indexes; spans default to 1. */
    column: number;
    row: number;
    columnSpan?: number;
    rowSpan?: number;
    content: Layout;
  }[];
}

export interface TabsLayout extends LayoutNode {
  type: 'tabs';
  options: {
    label: string;
    orientation: 'horizontal' | 'vertical';
  };
  items: { id: string; label: string; content: Layout }[];
}

/** Saved data only; registries, React elements, and runtime selection live separately. */
export type Layout = ViewerLayout | StackLayout | GridLayout | TabsLayout;
