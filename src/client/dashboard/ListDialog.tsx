import { DialogContent, DialogTitle, Stack, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import { CloseButton } from '../../shared/close-button'
import { Modal } from '../../shared/modal'

export function ListDialog({ title, empty, children }: { title: string; empty: string | null; children: ReactNode }) {
  return <Modal fullWidth maxWidth="lg">
    <Stack direction="row" sx={{ alignItems: 'center', pr: 2 }}>
      <DialogTitle sx={{ flex: 1, overflowWrap: 'anywhere' }}>{title}</DialogTitle>
      <CloseButton size="small">Close</CloseButton>
    </Stack>
    <DialogContent dividers sx={{
      p: 0, height: empty ? 'auto' : { xs: '80dvh', sm: '70vh' },
    }}>
      {empty ? <Typography sx={{ p: 3 }}>{empty}</Typography> : children}
    </DialogContent>
  </Modal>
}
