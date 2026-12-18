let previous: Promise<unknown> = Promise.resolve()

// This application uses one Node process; uploads and publish transitions share this queue.
export function serializeMediaMutation<T>(action: () => Promise<T>): Promise<T> {
  const result = previous.then(action, action)
  previous = result.catch(() => {})
  return result
}
