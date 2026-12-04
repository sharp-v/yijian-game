import test from 'node:test'
import assert from 'node:assert/strict'
import { axisDirections, gamepadButtonAction, gamepadButtonKey } from '../src/lib/gamepad.js'

test('standard gamepad buttons map to keyboard keys', () => {
  assert.equal(gamepadButtonKey(0), 'Enter')
  assert.equal(gamepadButtonKey(1), 'Escape')
  assert.equal(gamepadButtonKey(12), 'ArrowUp')
  assert.equal(gamepadButtonKey(13), 'ArrowDown')
  assert.equal(gamepadButtonKey(14), 'ArrowLeft')
  assert.equal(gamepadButtonKey(15), 'ArrowRight')
  assert.equal(gamepadButtonKey(99), null)
  assert.equal(gamepadButtonAction(0), 'confirm')
  assert.equal(gamepadButtonAction(15), 'right')
})

test('axis directions respect deadzone and choose the dominant axis', () => {
  assert.deepEqual(axisDirections([0, 0]), [])
  assert.deepEqual(axisDirections([0.3, -0.7]), ['up'])
  assert.deepEqual(axisDirections([-0.8, 0.2]), ['left'])
  assert.deepEqual(axisDirections([0.9, -0.2]), ['right'])
  assert.deepEqual(axisDirections([0.2, 0.85]), ['down'])
  assert.deepEqual(axisDirections([0.4, 0.4], 0.55), [])
})
