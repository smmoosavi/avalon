export function dropProps<K extends string>(...props: K[]) {
  const shouldForwardProp = (prop: string | number | symbol) => !props.includes(prop as any);
  return { shouldForwardProp };
}
