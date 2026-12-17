---
name: ui-practices
description: Apply the user's UI preferences when building or modifying frontend interfaces.
---

## Component responsibilities

Keep each component, hook, and provider at one level of abstraction.

- Prefer one file per production component.
- For components used only in stories or tests, prefer defining them in the
  story or test file that uses them.
- High-level code composes other units with minimal logic. For example, `App`
  can place the dashboard inside an access guard. Let the authentication layer
  track rejected tokens and interpret API errors.
- Low-level code owns one focused behavior and makes few assumptions about its
  surroundings. Keep related state and implementation details together, even
  when the logic is lengthy. For example, tabs can manage selection, keyboard
  navigation, and panel visibility while delegating panel content to a renderer.
- Consumers can require a context. Depend only on the values and operations it
  exposes. Leave how they are created and supplied to the provider.
- Keep feature-specific providers within the feature. Compose application-wide
  providers at the root.

## Wires and context

High-level components decide which parts communicate. Detailed components
consume the values and operations they need without knowing who else uses them.
Use the following patterns from `src/shared` where they help separate responsibilities.
A feature can use only the parts it needs.

- **Wires** define a typed contract for a value, operations, and events.
  For example, `OpenWire` carries a boolean, requests such as `close()`, and
  notifications such as `closed()`.
- **Controls** create or accept wires and provide them through context.
  `ModalControl` composes `OpenControl` and `SubmitControl` without subscribing
  to either value. Keep the behavior attached to those wires separate.
- **Context hooks** let consumers request a wire without depending on a
  particular control. Where explicit injection is useful, follow
  `useOpenWireContext(props.open$)`. Prefer the supplied wire, fall back to
  context, and report a missing required wire clearly.
- **Subscriptions** belong close to where a value is used. Use `useWire` to
  establish a connection and `useWireValue` where rendering depends on it.
  A button that only requests `open$.fns.open()` needs no subscription.
- **Logic components and hooks** implement operations with `useFn`. They can
  render nothing. Request actions through the wire when rules govern them.
  For example, calling `open$.fns.close()` lets `OpenSubmitWireLogic` prevent
  closing during submission. Writing `false` directly would bypass that rule.
- **Composition** selects optional behaviors. `CloseOnSuccess` listens for
  submission success and requests closing. Mount it where that relationship
  belongs so submission and modal logic remain independently reusable.
- **State providers** translate a wire into the contract a view needs.
  `SubmitButton` pairs `SubmitButtonStateProvider` with `BaseButton`. The
  provider supplies click, loading, and disabled state. The same behavior
  works with `BaseIconButton`, and both views only need button context.

## Visual stability

Keep UI interactions visually stable. Avoid brief loading or pending indicators
for fast local requests, especially label swaps or content changes that shift layout.
