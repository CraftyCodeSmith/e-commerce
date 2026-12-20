export type ClientIPOptions = {
  ipAddressHeaders?: string[];
  trustedProxies?: string[];
};

const DEFAULT_HEADERS: string[] = ["x-forwarded-for"];

function ipInCidr(ip: string, cidr: string): boolean {
  const [range, bitsStr] = cidr.split("/");
  if (!range || bitsStr === undefined) return ip === cidr;
  const bits = Number(bitsStr);
  if (!Number.isFinite(bits) || bits < 0 || bits > 32) return ip === cidr;

  const ipNum = ipToNumber(ip);
  const rangeNum = ipToNumber(range);
  if (ipNum === null || rangeNum === null) return ip === cidr;
  const mask = bits === 0 ? 0 : ~(0xffffffff >>> bits) & 0xffffffff;
  return (ipNum & mask) === (rangeNum & mask);
}

function ipToNumber(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  const nums = parts.map((part) => {
    const n = Number(part);
    return Number.isInteger(n) && n >= 0 && n <= 255 ? n : null;
  });
  if (nums.some((n) => n === null)) return null;
  return ((nums[0] ?? 0) << 24) | ((nums[1] ?? 0) << 16) | ((nums[2] ?? 0) << 8) | (nums[3] ?? 0);
}

function isTrustedProxy(ip: string, trustedProxies: string[]): boolean {
  return trustedProxies.some((proxy) => {
    if (!proxy) return false;
    return proxy.includes("/") ? ipInCidr(ip, proxy) : ip === proxy;
  });
}

/**
 * Resolve the client IP for rate limiting and session tracking.
 *
 * Precedence rule (single rule):
 * 1. Read the platform-injected header first (default `x-forwarded-for`,
 *    configurable via `ipAddressHeaders`, matching Better Auth's
 *    `advanced.ipAddressHeaders`).
 * 2. If the header holds a single address, use it.
 * 3. If it holds a chain and `trustedProxies` is configured, walk the chain
 *    right-to-left, skipping trusted hops; the first untrusted address is
 *    the client IP (matching Better Auth's `advanced.trustedProxies`).
 * 4. A multi-address chain with no trusted proxies is not client data and is
 *    skipped (falls through to the next header or `null`).
 *
 * Trusted proxies must be the actual IPs/CIDRs of reverse proxies in front of
 * this service. Clients can forge `x-forwarded-for`, so never treat a raw
 * multi-value chain as client input without a trusted proxy list.
 */
export function getClientIP(
  headers: { get(name: string): string | null },
  options: ClientIPOptions = {},
): string | null {
  const { ipAddressHeaders = DEFAULT_HEADERS, trustedProxies = [] } = options;

  for (const header of ipAddressHeaders) {
    const raw = headers.get(header);
    if (!raw) continue;

    const addresses = raw
      .split(",")
      .map((address) => address.trim())
      .filter(Boolean);

    if (addresses.length === 0) continue;

    if (addresses.length === 1) return addresses[0];

    if (trustedProxies.length > 0) {
      let index = addresses.length - 1;
      while (index >= 0 && isTrustedProxy(addresses[index], trustedProxies)) {
        index -= 1;
      }
      if (index >= 0) return addresses[index];
    }

    // Multiple addresses and no trusted proxies: do not treat client input
    // as the client IP. Try the next configured header.
  }

  return null;
}
