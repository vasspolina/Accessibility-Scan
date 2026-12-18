import dns from "node:dns/promises";
import net from "node:net";

export class UnsafeUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsafeUrlError";
  }
}

const BLOCKED_HOSTNAMES = new Set(["localhost", "0.0.0.0", "::1"]);

// The ranges a scan must never reach, held in a BlockList so the test is on
// the address's bits and not on how it happens to be written. The string
// prefixes this replaced let through "::" (the IPv6 form of 0.0.0.0), all of
// fe80::/10 past fe80:, the hex spelling of a mapped address
// (::ffff:7f00:1 is 127.0.0.1), NAT64 and 100.64.0.0/10. BlockList checks
// an IPv4-mapped IPv6 address against the IPv4 rules itself.
const RESERVED = new net.BlockList();
RESERVED.addSubnet("0.0.0.0", 8, "ipv4"); // "this network"
RESERVED.addSubnet("10.0.0.0", 8, "ipv4"); // RFC1918
RESERVED.addSubnet("100.64.0.0", 10, "ipv4"); // carrier-grade NAT
RESERVED.addSubnet("127.0.0.0", 8, "ipv4"); // loopback
RESERVED.addSubnet("169.254.0.0", 16, "ipv4"); // link-local
RESERVED.addSubnet("172.16.0.0", 12, "ipv4"); // RFC1918
RESERVED.addSubnet("192.168.0.0", 16, "ipv4"); // RFC1918
RESERVED.addAddress("::", "ipv6"); // unspecified
RESERVED.addAddress("::1", "ipv6"); // loopback
RESERVED.addSubnet("fe80::", 10, "ipv6"); // link-local
RESERVED.addSubnet("fc00::", 7, "ipv6"); // unique local
RESERVED.addSubnet("64:ff9b::", 96, "ipv6"); // NAT64, which wraps an IPv4 address

/** A URL's hostname keeps the brackets round an IPv6 literal; net does not take them. */
function unbracket(host: string): string {
  return host.replace(/^\[|\]$/g, "");
}

export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = unbracket(rawIp);
  const type = net.isIP(ip);
  if (type === 4) return RESERVED.check(ip, "ipv4");
  if (type === 6) return RESERVED.check(ip, "ipv6");
  return true; // not a parseable IP — treat as unsafe
}

/**
 * Validates a user-submitted URL before it's ever passed to Playwright's
 * page.goto(). This endpoint is public-facing, so without this check it
 * becomes an SSRF proxy into whatever network the backend is hosted on.
 * Resolves DNS to catch hostnames that point at internal IPs (not just
 * literal IP addresses in the URL).
 */
export async function assertSafeUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new UnsafeUrlError("That address isn't valid. Check it and try again.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new UnsafeUrlError("Only web addresses that start with http or https can be scanned.");
  }

  // Without the brackets, or no IPv6 literal is ever recognised: "[::1]"
  // matched neither the blocked names nor net.isIP, went to DNS and was
  // refused there with the wrong reason, and a public IPv6 address could not
  // be scanned at all.
  const hostname = unbracket(parsed.hostname.toLowerCase());
  if (BLOCKED_HOSTNAMES.has(hostname)) {
    throw new UnsafeUrlError("This address can't be scanned.");
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new UnsafeUrlError("This address can't be scanned.");
    }
    return parsed;
  }

  let addresses: string[];
  try {
    const results = await dns.lookup(hostname, { all: true });
    addresses = results.map((r) => r.address);
  } catch {
    // Shown to whoever typed the address, so it says what happened and what
    // to do about it. "Could not resolve host" named a DNS step the reader
    // has no reason to know, and read as a fault in the checker rather than
    // a typo in the box.
    throw new UnsafeUrlError(
      "We couldn't find a site at that address. Check the spelling and try again."
    );
  }

  if (addresses.length === 0 || addresses.some(isPrivateOrReservedIp)) {
    throw new UnsafeUrlError("This address can't be scanned.");
  }

  return parsed;
}
