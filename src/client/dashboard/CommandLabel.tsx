import { Box, Typography } from '@mui/material'
import type { ReactNode } from 'react'

export function CommandLabel({ title, identity, children }: {
  title: string
  identity?: string
  children?: ReactNode
}) {
  return <Box component="span" sx={{
    display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 1, width: '100%', containerType: 'inline-size',
    textAlign: 'left', fontWeight: 600, textTransform: 'none',
  }}>
    <Box component="span" sx={{ minWidth: 0, flex: 1, '@container (max-width: 280px)': { flexBasis: '100%' } }}>
      {title}
      {identity && <Typography component="span" variant="caption" sx={{
        display: 'block', color: 'text.secondary', fontWeight: 400,
      }}>{identity}</Typography>}
    </Box>
    {children}
  </Box>
}
