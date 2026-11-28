import type { AnserJsonEntry } from 'anser'
import type { CSSProperties } from 'react'

export interface TerminalTextRun {
  readonly text: string
  readonly style: Readonly<CSSProperties>
}

/**
 * Create the style attribute.
 * @name createStyle
 * @function
 * @param {AnserJsonEntry} bundle
 * @return {Object} returns the style object
 */
export function createStyle(bundle: AnserJsonEntry): CSSProperties {
  const style: CSSProperties = {};
  if (bundle.bg) {
    style.backgroundColor = `rgb(${bundle.bg})`;
  }
  if (bundle.fg) {
    style.color = `rgb(${bundle.fg})`;
  }
  style.fontWeight = 'normal';
  switch (bundle.decoration) {
    case 'bold':
      style.fontWeight = 'bolder';
      break;
    case 'dim':
      style.opacity = '0.5';
      break;
    case 'italic':
      style.fontStyle = 'italic';
      break;
    case 'hidden':
      style.visibility = 'hidden';
      break;
    case 'strikethrough':
      style.textDecoration = 'line-through';
      break;
    case 'underline':
      style.textDecoration = 'underline';
      break;
    default:
      break;
  }
  return style;
}

