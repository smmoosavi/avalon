import { type SxProps, type Theme } from '@mui/material';

export type Style = Exclude<SxProps<Theme>, ReadonlyArray<any>>;
export type Styles<K extends string> = Record<K, Style>;
export type StylesKey<S extends Styles<string>> = S extends Styles<infer K> ? K : never;
