import { spawn } from 'node:child_process'

const children = [
  spawn('node', ['--env-file-if-exists=.env.local', 'scripts/dev-api.js'], {
    stdio: 'inherit',
  }),
  spawn('npx', ['vite'], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  }),
]

function shutdown(signal) {
  for (const child of children) {
    if (!child.killed) child.kill(signal)
  }
}

process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))

for (const child of children) {
  child.on('exit', (code) => {
    shutdown('SIGTERM')
    process.exit(code ?? 0)
  })
}
