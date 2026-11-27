import { type ResponsiveStyleValue } from '@mui/system';

export function mapResponsive<T extends {}, U>(
  value: ResponsiveStyleValue<T> | undefined,
  mapper: (value: T) => U,
): ResponsiveStyleValue<U> | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (Array.isArray(value)) {
    return value.map((v) => (v === null ? null : mapper(v)));
  }
  if (typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, v]) => {
        return [key, v === null ? null : mapper(v)];
      }),
    );
  }
  return mapper(value);
}
