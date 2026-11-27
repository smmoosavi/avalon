import { type SxProps } from '@mui/material';

export function mergeSx<Theme extends object = {}>(
  ...sxs: (boolean | string | undefined | SxProps<Theme>)[]
): SxProps<Theme> | undefined {
  if (sxs.length <= 1) {
    return sxs[0] as any;
  }
  const res = [];
  for (const sx of sxs) {
    if (Array.isArray(sx)) {
      res.push(...sx);
    } else {
      res.push(sx);
    }
  }
  return res;
}
