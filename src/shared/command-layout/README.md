# Layouts and viewers

<!-- Update when layout types, rendering behavior, or viewer registration change. Keep dashboard rollout details in the frontend checklist. -->

Saved layout definitions contain JSON values only. Containers arrange children; viewer leaves identify content; optional wrappers compose single-child presentation. Runtime elements, context, selection, and async resources are separate.

```tsx
const viewers = {
  command: <CommandViewer />,
  filler: <FillerViewer />,
};

<Box sx={{ width: '100%', height: 600 }}>
  <LayoutProvider viewers={viewers}>
    <LayoutRenderer layout={definition} />
  </LayoutProvider>
</Box>
```

Registry values are static React elements. They can have preset props or composed children, such as `<ListViewer><FancyItems /></ListViewer>`. Each rendered instance receives its own nearest `ViewerContext`, so static elements can appear in multiple leaves with independent local state. A viewer calls `useViewerOptions('command')` to get its typed options (`{ commandId }`). Nested components can read the same context. `ViewerContext` also exposes the complete discriminated definition for components shared by multiple kinds. When rendered by `LayoutRenderer`, the context includes the viewer node’s `id`, scoped to that layout. Standalone `ViewerRenderer` definitions can omit it. No render callback or prop injection is used.

```json
{
  "type": "stack",
  "id": "root",
  "wrap": [
    {
      "type": "withTitle",
      "options": {
        "title": "Workspace"
      }
    }
  ],
  "options": {
    "direction": "horizontal",
    "gap": 8
  },
  "items": [
    {
      "size": "1fr",
      "content": {
        "type": "viewer",
        "id": "build",
        "kind": "command",
        "options": {
          "commandId": "build-command"
        },
        "wrap": [
          {
            "type": "withTitle",
            "options": {
              "title": "Build command"
            }
          },
          {
            "type": "panel"
          }
        ]
      }
    },
    {
      "size": "1fr",
      "content": {
        "type": "viewer",
        "id": "placeholder",
        "kind": "filler",
        "options": {
          "name": "preview",
          "title": "Preview"
        },
        "wrap": [
          {
            "type": "panel"
          }
        ]
      }
    }
  ]
}
```

## Viewers and wrappers

`Layout` is the union of `StackLayout`, `GridLayout`, `TabsLayout`, and `ViewerLayout`. Every container keeps type-specific settings inside `options`: stacks have `direction` and `gap`; grids have `columns`, `rows`, and `gap`; tabs have `label` and `orientation`. Structural `items` stay beside `type`, `id`, and `wrap` at the node level. A viewer has `kind` and a separate, kind-specific `options` object. Built-in option shapes describe `command: { commandId: string }` and `filler: { name: string; title?: string }`; the layout library supplies no command execution or viewer implementations. Filler content is defined only in Storybook. A title in filler options belongs to that viewer; panels have no title field.

Every node supports `wrap`. Its first entry is outermost: `[withTitle, panel]` produces a title wrapper around a scrolling panel around the content. The built-in `withTitle` wrapper reserves header space and fills the remainder with its child. The `panel` wrapper only fits its assigned area and scrolls overflowing content. Without it, the node provides bounded containment with hidden overflow, appropriate for viewers managing their own viewport. Stack/grid item wrappers may scroll oversized child layouts; normal bounded viewers do not produce a second scrollbar.

`LayoutProvider` accepts optional static `wrappers` elements to extend or override the defaults. Custom wrappers read `{ options, children }` from `useWrapper('yourType')` and render the child wherever appropriate. Wrapper-specific data stays under `options`. Container primitives `LayoutStack`, `LayoutGrid`, and `LayoutTabs` accept `layout` and render their children recursively under the provider. `LayoutRenderer` applies the node’s `wrap` list; the container primitives render only their container body. `LayoutPanel` and `WithTitle` are context-based wrapper elements.

Extend the option maps through TypeScript module augmentation of the library's `types` module. This adds typed registry keys and preserves the relationship between each discriminant and its options:

```ts
declare module './types' {
  interface ViewerOptionsMap {
    list: { items: string[] };
    filler2: { name: string; title?: string };
  }
  interface WrapperOptionsMap {
    frame: { label: string };
  }
}
```

Use the actual relative/import path to the exported types module from your file. All custom options must remain JSON serializable; functions, React elements, promises, and async resources belong in runtime context. Viewers registered under different kinds may share an element; those components can narrow `useContext(ViewerContext)` by kind. Keys with no wrapper options use `undefined` in `WrapperOptionsMap` and omit `options` in saved definitions.

## Boundaries and state

Unknown or unregistered viewer/wrapper kinds show a local explanatory fallback. Rendering errors are contained per layout node, leaving siblings usable. Replacing a failed node definition with a new immutable object retries rendering. Use immutable updates for definitions. Each node also has a Suspense boundary: the default fallback is `null`, avoiding brief loading indicators; an application can provide `LayoutProvider suspenseFallback` when it needs a visible pending state. There is no built-in spinner or label swap. Boundaries handle render failures and suspended rendering, not event-handler errors or arbitrary rejected asynchronous work. Parsing and runtime validation of uploaded definitions remain future boundary-layer work.

Node IDs must be stable and unique throughout a definition; tab item IDs must be unique within their group. Reordering siblings with stable IDs preserves local state. Changing a viewer kind resets its view state. Removing nodes, moving them to another parent, or changing wrapper composition can unmount content. Keep wrappers and IDs stable when updating options if view state should persist.

For runtime content, `TabLayout` accepts `label`, `orientation`, items with an
`id` and a React `label`, and `renderPanel(item, active)`. The renderer can
return `null` for inactive panels to defer mounting their contents. The saved
layout renderer uses this component and keeps all its children mounted.

Standalone vertical `TabLayout` lists can set `stackOnMobile` to place the scrollable list above the panel below the small theme breakpoint. Arrow keys remain vertical. This option is used in dashboard dialogs and does not change saved layouts.

Tabs declare `options.label` (accessible tablist name), `options.orientation` (`horizontal` or `vertical`), and `items: [{ id, label, content }]`. MUI handles arrow keys, Home/End, and Enter/Space activation. Tabs and panels have associated IDs. Selection is local react-wire state outside the definition: reorder retains selection; removal selects the first remaining item; an empty list has no panels. All panels mount immediately and remain mounted while hidden. Callers own subscriptions and execution policy, including inactive viewers. Layouts never start or stop commands. Selection is not persisted or externally controlled.

## Geometry

Give the renderer a parent with a definite width and height. Sizes support nonnegative `px` and `%`, and positive `fr` weights, including decimals. Percentages use the axis length after gaps, so `25%` plus `75%` fills it without gap overflow. Pixels/percentages reserve space first; fractions divide all remaining space proportionally, even when weights sum to less than one. Fraction tracks have zero intrinsic minima. Gap is a nonnegative pixel number, default 8, independent of MUI spacing.

Definitions must fit the bounded parent: avoid percentage totals above 100%, or fixed sizes plus percentages plus gaps exceeding the available axis. Stacks independently size each child within that stack; nested splits share no positions. Both stacks and grids use CSS Grid. Grids declare explicit `options.columns` and `options.rows` with the same sizing rules; items specify one-based `column` and `row`, plus positive integer `columnSpan` and `rowSpan` (default 1). Placements stay within declared tracks; overlaps follow CSS painting order. No implicit placement or arbitrary CSS track expressions are supported. Placement belongs to the parent item, while its `content` can be any layout.

No configuration parser, uploads, persistence, execution integration, backend changes, resizing, maximize, docking, drag/drop, responsive variants, or iframe/HTML/SVG/chart implementations are included.

## Stories

Layout stories show the current definition beside the preview using the shared `JsonViewer`, with bounded scrolling; the JSON stacks below the preview on narrow screens. Read-only geometry and composition assertions share interactive stories. Tests that change selection, remove tabs, scroll content, recover errors, or resolve suspended content live separately under the respective `Tests` groups, reusing static elements and definitions. Filler counters verify independent view state and retention; fixtures contain no API imports.
