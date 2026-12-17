import { Box, alpha, type SxProps, type Theme } from '@mui/material'
import type { ReactNode } from 'react'
import { mergeSx } from '../styles'

export interface FillerProps {
  children?: ReactNode
  center?: boolean
  sx?: SxProps<Theme>
}

export function Filler({ children, center = false, sx }: FillerProps) {
  return (
    <Box sx={mergeSx<Theme>(theme => ({
      boxSizing: 'border-box',
      width: '100%',
      height: '100%',
      bgcolor: 'action.hover',
      backgroundImage: `repeating-linear-gradient(135deg, transparent 0 7px, ${alpha(theme.palette.text.primary, 0.035)} 7px 8px)`,
      boxShadow: `inset 0 1px 5px ${alpha(theme.palette.common.black, 0.12)}`,
      ...(center && { display: 'flex', alignItems: 'center', justifyContent: 'center' }),
    }), sx)}>
      {children}
    </Box>
  )
}
