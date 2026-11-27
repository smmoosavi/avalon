export interface Defer<T> {
  promise: Promise<T>
  resolve: (value: T | PromiseLike<T>) => void
  reject: (reason?: unknown) => void
}

export function defer<T = void>(): Defer<T> {
  let resolve!: Defer<T>['resolve']
  let reject!: Defer<T>['reject']
  const promise = new Promise<T>((fulfill, fail) => {
    resolve = fulfill
    reject = fail
  })
  return { promise, resolve, reject }
}
