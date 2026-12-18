import { useState } from 'react'
import { Box, ButtonBase, Paper, Stack, Typography } from '@mui/material'
import { LayoutPreview } from './LayoutPreview'
import type { dashboardModel } from './model'

type Project = ReturnType<typeof dashboardModel>['projects'][number]

export function ProjectSection({ project }: { project: Project }) {
  const [expanded, setExpanded] = useState(true)
  return <Stack component="section" spacing={1}>
    <Typography component="h2" variant="h6">
      <ButtonBase
        aria-expanded={expanded}
        onClick={() => setExpanded(value => !value)}
        sx={{
          font: 'inherit', fontWeight: 700, gap: 1.5, pl: 0.5, borderRadius: 1, maxWidth: '100%', overflowWrap: 'anywhere',
          '&:focus-visible': { outline: '2px solid currentColor', outlineOffset: 3 },
        }}
      >
        <Box aria-hidden sx={{
          color: 'text.secondary', width: 8, height: 8, flexShrink: 0, borderRight: 2, borderBottom: 2,
          transform: expanded ? 'rotate(45deg)' : 'rotate(-45deg)',
        }} />
        {project.id}
      </ButtonBase>
    </Typography>
    {expanded && project.layouts.map(item =>
      <Paper key={item.owner.fileId} component="article" variant="outlined" sx={{ overflow: 'hidden', borderRadius: 2, boxShadow: '0 2px 6px #19335408' }}>
        <Typography component="h3" variant="subtitle1" sx={{
          px: 1.5, py: 0.75, fontWeight: 650, overflowWrap: 'anywhere',
          bgcolor: theme => theme.palette.mode === 'dark' ? theme.palette.action.hover : '#eaf0f8', borderBottom: 1, borderColor: 'divider',
        }}>
          {item.title}
        </Typography>
        <LayoutPreview item={item} />
      </Paper>
    )}
  </Stack>
}
