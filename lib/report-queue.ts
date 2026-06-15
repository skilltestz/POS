const MAX_CONCURRENT = 3

let running = 0
const queue: Array<() => void> = []

function drain() {
  while (running < MAX_CONCURRENT && queue.length > 0) {
    const next = queue.shift()!
    running++
    next()
  }
}

export function enqueueReport<T>(fn: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const run = () => {
      fn()
        .then(resolve)
        .catch(reject)
        .finally(() => {
          running--
          drain()
        })
    }
    queue.push(run)
    drain()
  })
}
