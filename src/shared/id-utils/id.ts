import { useState } from 'react';

export function createId(prefix: string = '') {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const id = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return prefix + id;
}

export function useId(prefix: string = '') {
  const [id] = useState(() => createId(prefix));
  return id;
}
