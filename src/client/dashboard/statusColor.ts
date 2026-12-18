import type { Theme } from '@mui/material/styles'

export function statusColor(tone: 'success' | 'warning' | 'error' | 'primary') {
  return ({ palette }: Theme) => palette[tone][palette.mode === 'dark' ? 'light' : 'dark']
}
