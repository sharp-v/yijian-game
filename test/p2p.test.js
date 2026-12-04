import assert from 'node:assert/strict'
import test from 'node:test'
import { decodeSignal, encodeSignal, parseSignal, supportsP2P } from '../src/lib/p2p.js'

const SDP = 'v=0\r\no=- 1 1 IN IP4 0.0.0.0\r\na=candidate:1 1 udp 1 192.168.1.2 5000 typ host\r\n'

test('P2P signal round trip keeps SDP and room id', () => {
  const code = encodeSignal(SDP, 'P2P-ABC123')
  const parsed = parseSignal(code)
  assert.equal(parsed.sdp, SDP)
  assert.equal(parsed.roomId, 'P2P-ABC123')
  assert.equal(decodeSignal(code), SDP)
})

test('P2P signal accepts whitespace and missing room id', () => {
  const code = encodeSignal(SDP, '')
  const formatted = `  ${code.slice(0, 8)}\n${code.slice(8)}  `
  assert.equal(decodeSignal(formatted), SDP)
})

test('P2P signal rejects a foreign code', () => {
  assert.throws(() => decodeSignal('hello'), /配对码格式不正确/)
})

test('P2P signal rejects broken base64', () => {
  assert.throws(() => decodeSignal('YJ1:not-valid-base64'), /配对码已损坏/)
})

test('P2P reports unsupported outside a browser', () => {
  assert.equal(supportsP2P(), false)
})
