import test from 'node:test'
import assert from 'node:assert/strict'
import healthHandler from '../api/health.js'

test('health endpoint returns an ok response', async () => {
  const response = {
    statusCode: 0,
    body: null,
    status(code) {
      this.statusCode = code
      return this
    },
    json(body) {
      this.body = body
      return this
    },
  }

  healthHandler({}, response)

  assert.equal(response.statusCode, 200)
  assert.deepEqual(response.body.status, 'ok')
  assert.equal(response.body.service, 'knowsphere-ai')
  assert.equal(typeof response.body.timestamp, 'string')
})
