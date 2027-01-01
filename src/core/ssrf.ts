import net from "node:net";
import dns from "node:dns/promises";

export interface SsrfValidationOptions {
  allowLocalhost?: boolean;
  skipDnsLookup?: boolean;
}

export interface SsrfValidationResult {
  allowed: boolean;
  reason?: string;
  normalizedUrl?: URL;
  /** Pre-validated resolved IP to pin at connect time (prevents DNS rebinding TOCTOU). */
  resolvedIp?: string;
  resolvedFamily?: 4 | 6;
}

function parseIpv4(ip: string): [number, number, number, number] | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return [nums[0]!, nums[1]!, nums[2]!, nums[3]!];
}

export function isBlockedIpAddress(
  ip: string,
  allowLocalhost = false,
): boolean {
  const normalized = ip.trim().toLowerCase();

  // Unwrap IPv4-mapped IPv6 addresses (e.g. ::ffff:127.0.0.1).
  // Block non-dotted-quad hex forms (e.g. ::ffff:7f00:1) defensively.
  if (normalized.startsWith("::ffff:")) {
    const mapped = normalized.slice(7);
    if (net.isIPv4(mapped)) {
      return isBlockedIpAddress(mapped, allowLocalhost);
    }
    return true;
  }

  if (net.isIPv4(normalized)) {
    const parsed = parseIpv4(normalized);
    if (!parsed) return true;
    const [a, b] = parsed;

    if (a === 127) return !allowLocalhost;
    if (a === 0) return true; // 0.0.0.0/8 unspecified
    if (a === 10) return true; // RFC1918
    if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
    if (a === 192 && b === 168) return true; // RFC1918
    if (a === 169 && b === 254) return true; // Link-local & cloud metadata
    if (a === 100 && b >= 64 && b <= 127) return true; // Carrier-grade NAT
    if (a >= 224) return true; // Multicast & reserved
    return false;
  }

  if (net.isIPv6(normalized)) {
    if (normalized === "::1" || normalized === "0:0:0:0:0:0:0:1") {
      return !allowLocalhost;
    }
    if (normalized === "::") return true;
    // Block deprecated IPv4-compatible IPv6 addresses (e.g. ::127.0.0.1, ::169.254.169.254)
    if (normalized.startsWith("::") && normalized.includes(".")) {
      return true;
    }
    // Block NAT64 well-known prefixes (64:ff9b::/96 and 64:ff9b:1::/48)
    if (normalized.startsWith("64:ff9b:")) {
      return true;
    }
    // fc00::/7 unique local, fe80::/10 link-local, ff00::/8 multicast
    if (
      normalized.startsWith("fc") ||
      normalized.startsWith("fd") ||
      normalized.startsWith("fe8") ||
      normalized.startsWith("fe9") ||
      normalized.startsWith("fea") ||
      normalized.startsWith("feb") ||
      normalized.startsWith("ff")
    ) {
      return true;
    }
    return false;
  }

  return true;
}

/**
 * Validates an external CLI adapter URL against SSRF rules:
 * - Enforces https:// unless allowLocalhost is set for loopback hosts
 * - Rejects embedded credentials in URLs
 * - Resolves DNS and blocks RFC1918, loopback, link-local, multicast, NAT64, transition, and metadata IPs
 * - Returns the validated resolved IP so HTTP clients can pin it and prevent DNS rebinding TOCTOU
 */
export async function validateAdapterUrl(
  rawUrl: string,
  options: SsrfValidationOptions = {},
): Promise<SsrfValidationResult> {
  const allowLocalhost = Boolean(options.allowLocalhost);
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { allowed: false, reason: "Invalid URL syntax." };
  }

  if (parsed.username || parsed.password) {
    return { allowed: false, reason: "URL credentials are not permitted." };
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  const isLoopbackHost =
    hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";

  if (parsed.protocol === "http:") {
    if (!allowLocalhost || !isLoopbackHost) {
      return {
        allowed: false,
        reason:
          "Only https:// adapter URLs are allowed (use --allow-localhost for http://127.0.0.1 dev testing).",
      };
    }
  } else if (parsed.protocol !== "https:") {
    return {
      allowed: false,
      reason: `Unsupported protocol "${parsed.protocol}". Use https://.`,
    };
  }

  if (
    hostname === "metadata.google.internal" ||
    hostname === "metadata.azure.com" ||
    hostname.endsWith(".internal")
  ) {
    return {
      allowed: false,
      reason: `Blocked internal metadata hostname "${hostname}".`,
    };
  }

  const ipFamily = net.isIP(hostname);
  if (ipFamily === 4 || ipFamily === 6) {
    if (isBlockedIpAddress(hostname, allowLocalhost)) {
      return {
        allowed: false,
        reason: `Blocked private, metadata, or disallowed IP address "${hostname}".`,
      };
    }
    return {
      allowed: true,
      normalizedUrl: parsed,
      resolvedIp: hostname,
      resolvedFamily: ipFamily,
    };
  }

  if (isLoopbackHost) {
    if (!allowLocalhost) {
      return {
        allowed: false,
        reason: "Loopback host requires explicit --allow-localhost flag.",
      };
    }
    return {
      allowed: true,
      normalizedUrl: parsed,
      resolvedIp: "127.0.0.1",
      resolvedFamily: 4,
    };
  }

  if (!options.skipDnsLookup) {
    try {
      const addresses = await dns.lookup(hostname, { all: true });
      if (addresses.length === 0) {
        return { allowed: false, reason: `DNS lookup returned no addresses for "${hostname}".` };
      }
      for (const entry of addresses) {
        if (isBlockedIpAddress(entry.address, allowLocalhost)) {
          return {
            allowed: false,
            reason: `Hostname "${hostname}" resolved to blocked IP "${entry.address}".`,
          };
        }
      }
      const first = addresses[0]!;
      return {
        allowed: true,
        normalizedUrl: parsed,
        resolvedIp: first.address,
        resolvedFamily: first.family === 6 ? 6 : 4,
      };
    } catch (err) {
      return {
        allowed: false,
        reason: `DNS lookup failed for "${hostname}": ${err instanceof Error ? err.message : "unknown error"}`,
      };
    }
  }

  return { allowed: true, normalizedUrl: parsed };
}
