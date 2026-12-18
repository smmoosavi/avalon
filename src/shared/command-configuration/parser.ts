import { MAX_FILE_BYTES, validateCommandFile, validateConfig, type Result } from './validation'

/** Parse fresh text on each load. Both validators inspect raw values before applying defaults. */
function parse<T>(text: string, filename: string, validate: (value: unknown, filename: string) => Result<T>): Result<T> {
  if (text.length > MAX_FILE_BYTES || new TextEncoder().encode(text).byteLength > MAX_FILE_BYTES) return {
    ok: false, errors: [{ filename, path: [], code: 'limit', message: `File exceeds ${MAX_FILE_BYTES} bytes` }],
  }
  let value: unknown
  try {
    value = Bun.TOML.parse(text)
  } catch (error) {
    // Bun's line and column identify the JavaScript call site.
    const message = error instanceof Error ? error.message : 'Unable to parse TOML'
    return { ok: false, errors: [{ filename, path: [], code: 'syntax', message }] }
  }
  return validate(value, filename)
}

export const parseConfig = (text: string, filename: string) => parse(text, filename, validateConfig)
export const parseCommandFile = (text: string, filename: string) => parse(text, filename, validateCommandFile)
