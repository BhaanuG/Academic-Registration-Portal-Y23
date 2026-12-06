import net from 'node:net'

// Cloudflare's published ranges: https://www.cloudflare.com/ips-v4 and https://www.cloudflare.com/ips-v6
const cloudflare = new net.BlockList()
for (const range of '173.245.48.0/20 103.21.244.0/22 103.22.200.0/22 103.31.4.0/22 141.101.64.0/18 108.162.192.0/18 190.93.240.0/20 188.114.96.0/20 197.234.240.0/22 198.41.128.0/17 162.158.0.0/15 104.16.0.0/13 104.24.0.0/14 172.64.0.0/13 131.0.72.0/22'.split(' ')) {
  const [address, prefix] = range.split('/')
  cloudflare.addSubnet(address, Number(prefix), 'ipv4')
}
for (const range of '2400:cb00::/32 2606:4700::/32 2803:f800::/32 2405:b500::/32 2405:8100::/32 2a06:98c0::/29 2c0f:f248::/32'.split(' ')) {
  const [address, prefix] = range.split('/')
  cloudflare.addSubnet(address, Number(prefix), 'ipv6')
}

/** A real IP address with IPv4-mapped IPv6 unwrapped, or null for anything else. */
function parse(value) {
  const ip = String(value || '').trim()
  const mapped = ip.toLowerCase().startsWith('::ffff:') ? ip.slice(7) : ip
  if (net.isIPv4(mapped)) return mapped
  return net.isIPv6(ip) ? ip : null
}

/**
 * One rate-limit bucket per visitor. An IPv6 user usually holds a whole /64, so all of it counts as one
 * address; without this, one home connection would get billions of fresh sign-in budgets.
 */
function bucket(ip) {
  if (!net.isIPv6(ip)) return ip
  const [head, tail = ''] = ip.toLowerCase().split('::')
  const left = head ? head.split(':') : []
  const right = tail ? tail.split(':') : []
  const groups = [...left, ...Array(8 - left.length - right.length).fill('0'), ...right]
  return `${groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':')}::/64`
}

/**
 * The visitor's address, as a rate-limit key. Behind Cloudflare every request arrives from its edge, so
 * the real visitor is in cf-connecting-ip. That header is trusted only when the connection really came
 * from Cloudflare: anyone calling the site directly could forge it. Anything that is not an IP address
 * shares one 'unknown' bucket, so made-up values cannot each get a fresh budget.
 */
export function clientIp(request) {
  const hop = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  if (!hop) return 'local'
  const from = parse(hop)
  if (!from) return 'unknown'
  const edge = cloudflare.check(from, net.isIPv6(from) ? 'ipv6' : 'ipv4')
  const real = edge && parse(request.headers.get('cf-connecting-ip'))
  return bucket(real || from)
}
