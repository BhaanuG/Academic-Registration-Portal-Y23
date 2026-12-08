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

test('IPv6 visitors count per /64 and odd values share one bucket', () => {
  assert.equal(clientIp(req({ 'x-forwarded-for': '2001:db8:aa:1::5' })), '2001:db8:aa:1::/64')
  assert.equal(clientIp(req({ 'x-forwarded-for': '2001:0db8:00aa:0001:ffff:1:2:3' })), '2001:db8:aa:1::/64')
  assert.equal(clientIp(req({ 'x-forwarded-for': '172.70.1.2', 'cf-connecting-ip': '2409:40f0:1:2:3:4:5:6' })), '2409:40f0:1:2::/64')
  assert.equal(clientIp(req({ 'x-forwarded-for': '::ffff:203.0.113.5' })), '203.0.113.5')
  assert.equal(clientIp(req({ 'x-forwarded-for': 'not-an-ip' })), 'unknown')
  assert.equal(clientIp(req({ 'x-forwarded-for': '10.0.0.1|x' })), 'unknown')
})

test('no headers falls back to local', () => {
  assert.equal(clientIp(req({})), 'local')
})
