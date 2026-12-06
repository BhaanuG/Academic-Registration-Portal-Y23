import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clientIp } from '../src/lib/client-ip.js'

const req = (headers) => ({ headers: new Headers(headers) })

test('behind Cloudflare the real visitor address is used', () => {
  assert.equal(clientIp(req({ 'x-forwarded-for': '172.70.1.2', 'cf-connecting-ip': '49.37.1.9' })), '49.37.1.9')
  assert.equal(clientIp(req({ 'x-forwarded-for': '2606:4700::1', 'cf-connecting-ip': '49.37.1.9' })), '49.37.1.9')
  assert.equal(clientIp(req({ 'x-forwarded-for': '::ffff:172.70.1.2', 'cf-connecting-ip': '49.37.1.9' })), '49.37.1.9')
})

test('cf-connecting-ip is ignored unless the request came from Cloudflare', () => {
  assert.equal(clientIp(req({ 'x-forwarded-for': '203.0.113.5', 'cf-connecting-ip': '49.37.1.9' })), '203.0.113.5')
  assert.equal(clientIp(req({ 'x-forwarded-for': '172.70.1.2', 'cf-connecting-ip': 'not-an-ip' })), '172.70.1.2')
  assert.equal(clientIp(req({ 'x-forwarded-for': '172.70.1.2' })), '172.70.1.2')
})

test('no headers falls back to local', () => {
  assert.equal(clientIp(req({})), 'local')
})
