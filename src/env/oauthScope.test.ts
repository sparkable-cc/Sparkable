// This test runs in Node and has to read the Go server's source file
// oxlint-disable-next-line import/no-nodejs-modules
import {readFileSync} from 'node:fs'

import {OAUTH_SCOPE} from '#/env'

const SERVER_GO = `${__dirname}/../../bskyweb/cmd/bskyweb/server.go`

describe('OAUTH_SCOPE', () => {
  /*
   * The authorization server only grants what the hosted client metadata
   * declares, so the copy the Go server publishes has to match what the app
   * requests. This runs with the default proxy DIDs, i.e. the production value.
   */
  it('matches the scope the web server publishes', () => {
    const match = readFileSync(SERVER_GO, 'utf8').match(
      /const oauthScope = "([^"]+)"/,
    )
    expect(match?.[1]).toBe(OAUTH_SCOPE)
  })

  it('never asks for the catch-all transitional permissions', () => {
    expect(OAUTH_SCOPE).not.toMatch(/transition:/)
  })

  it('has no empty or duplicate entries', () => {
    const entries = OAUTH_SCOPE.split(' ')
    expect(entries).not.toContain('')
    expect(new Set(entries).size).toBe(entries.length)
  })
})
