import { useState } from 'react'
import { Box, ButtonBase, Paper, Stack, Typography } from '@mui/material'
import { Filler } from '../../shared/filler'
import type { dashboardModel } from './model'

type Project = ReturnType<typeof dashboardModel>['projects'][number]

export function ProjectSection({ project }: { project: Project }) {
  const [expanded, setExpanded] = useState(true)
  return <Stack component="section" spacing={1.5}>
    <Typography component="h2" variant="h6">
      <ButtonBase
        aria-expanded={expanded}
        onClick={() => setExpanded(value => !value)}
        sx={{
          font: 'inherit', gap: 1.5, maxWidth: '100%', overflowWrap: 'anywhere',
          '&:focus-visible': { outline: '2px solid currentColor', outlineOffset: 3 },
        }}
      >
        <Box aria-hidden sx={{
          width: 9, height: 9, flexShrink: 0, borderRight: 2, borderBottom: 2,
          transform: expanded ? 'rotate(45deg)' : 'rotate(-45deg)',
        }} />
        {project.id}
      </ButtonBase>
    </Typography>
    {expanded && project.layouts.map(({ owner, title }) =>
      <Paper key={owner.fileId} component="article" variant="outlined" sx={{ overflow: 'hidden' }}>
        <Typography component="h3" variant="subtitle1" sx={{ px: 2, py: 1, overflowWrap: 'anywhere' }}>
          {title}
        </Typography>
        <Filler sx={{ height: 'clamp(10rem, 30vh, 24rem)' }} />
      </Paper>
    )}
  </Stack>
}
