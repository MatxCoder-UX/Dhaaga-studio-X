import assert from 'node:assert/strict'
import test from 'node:test'
import { getPaginationItems } from './pagination.js'

test('pagination shows the opening pages, ellipsis, and final page', () => {
  assert.deepEqual(getPaginationItems(1, 50), [1, 2, 3, 'end-ellipsis', 50])
})

test('pagination keeps nearby pages visible when browsing the middle', () => {
  assert.deepEqual(getPaginationItems(24, 50), [1, 'start-ellipsis', 23, 24, 25, 'end-ellipsis', 50])
})

test('pagination shows the final pages near the end and all pages for short lists', () => {
  assert.deepEqual(getPaginationItems(50, 50), [1, 'start-ellipsis', 48, 49, 50])
  assert.deepEqual(getPaginationItems(2, 4), [1, 2, 3, 4])
})
