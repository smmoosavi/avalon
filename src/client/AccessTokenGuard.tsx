import type { ReactNode } from 'react'
import { useWireValue } from '@forminator/react-wire'
import { useAccessWire } from './AccessControl'
import { Box, Stack, Typography } from '@mui/material'
import terminalKey from './terminal-key.svg'

export function AccessTokenGuard({ children }: { children: ReactNode }) {
  const access = useWireValue(useAccessWire())
  if (access === 'present') return children

  return <Box component="main" sx={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', p: 3 }}>
    <Stack spacing={1.5} sx={{ alignItems: 'center', textAlign: 'center', maxWidth: 440 }}>
      <img src={terminalKey} alt="" width="144" height="112" />
      <Typography component="h1" variant="h5" sx={{ fontWeight: 700, color: theme => theme.palette.mode === 'dark' ? theme.palette.text.primary : '#193354', textWrap: 'balance' }}>
        Connect to Command Center
      </Typography>
      <Typography role="status" color="text.secondary" sx={{ textWrap: 'balance' }}>
        {access === 'rejected'
          ? 'Your access token is invalid or expired. Open the latest URL printed in the terminal to reconnect.'
          : 'Open the full URL printed in the terminal when you started Command Center. It includes your access token.'}
      </Typography>
    </Stack>
  </Box>
}
