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

/**
 * The visitor's address. Behind Cloudflare every request arrives from its edge, so the real visitor is
 * in cf-connecting-ip. That header is trusted only when the connection really came from Cloudflare:
 * anyone calling the site directly could forge it.
 */
export function clientIp(request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local'
  const real = request.headers.get('cf-connecting-ip')?.trim()
  const from = ip.toLowerCase().startsWith('::ffff:') ? ip.slice(7) : ip // IPv4-mapped IPv6
  const edge = net.isIP(from) && cloudflare.check(from, net.isIP(from) === 6 ? 'ipv6' : 'ipv4')
  return edge && net.isIP(real) ? real : ip
}
