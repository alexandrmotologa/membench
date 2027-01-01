import { describe, expect, it } from "vitest";
import { isBlockedIpAddress, validateAdapterUrl } from "../src/core/ssrf";

describe("Anti-SSRF CLI adapter guard", () => {
  it("blocks RFC1918, loopback, link-local, metadata, and IPv4-mapped IPv6 addresses", () => {
    expect(isBlockedIpAddress("127.0.0.1", false)).toBe(true);
    expect(isBlockedIpAddress("127.0.0.1", true)).toBe(false);
    expect(isBlockedIpAddress("10.0.0.5", true)).toBe(true);
    expect(isBlockedIpAddress("172.16.12.4", true)).toBe(true);
    expect(isBlockedIpAddress("192.168.1.10", true)).toBe(true);
    expect(isBlockedIpAddress("169.254.169.254", true)).toBe(true);
    expect(isBlockedIpAddress("0.0.0.0", true)).toBe(true);
    expect(isBlockedIpAddress("::1", false)).toBe(true);
    expect(isBlockedIpAddress("::1", true)).toBe(false);
    expect(isBlockedIpAddress("::ffff:127.0.0.1", false)).toBe(true);
    expect(isBlockedIpAddress("::ffff:169.254.169.254", true)).toBe(true);
    expect(isBlockedIpAddress("::ffff:7f00:1", true)).toBe(true);
    expect(isBlockedIpAddress("::127.0.0.1", true)).toBe(true);
    expect(isBlockedIpAddress("64:ff9b::169.254.169.254", true)).toBe(true);
    expect(isBlockedIpAddress("fe80::1", true)).toBe(true);
    expect(isBlockedIpAddress("fc00::1", true)).toBe(true);
    expect(isBlockedIpAddress("93.184.216.34", false)).toBe(false);
  });

  it("enforces HTTPS by default and requires --allow-localhost for loopback HTTP", async () => {
    const plainHttp = await validateAdapterUrl("http://example.com/adapter", {
      skipDnsLookup: true,
    });
    expect(plainHttp.allowed).toBe(false);

    const loopbackNoFlag = await validateAdapterUrl("http://127.0.0.1:4000/adapter", {
      allowLocalhost: false,
      skipDnsLookup: true,
    });
    expect(loopbackNoFlag.allowed).toBe(false);

    const loopbackWithFlag = await validateAdapterUrl("http://127.0.0.1:4000/adapter", {
      allowLocalhost: true,
      skipDnsLookup: true,
    });
    expect(loopbackWithFlag.allowed).toBe(true);

    const metadata = await validateAdapterUrl(
      "https://metadata.google.internal/computeMetadata/v1/",
      { allowLocalhost: true, skipDnsLookup: true },
    );
    expect(metadata.allowed).toBe(false);

    const creds = await validateAdapterUrl("https://user:pass@example.com/hook", {
      skipDnsLookup: true,
    });
    expect(creds.allowed).toBe(false);

    const validHttps = await validateAdapterUrl("https://93.184.216.34/v1/membench", {
      skipDnsLookup: true,
    });
    expect(validHttps.allowed).toBe(true);
    expect(validHttps.resolvedIp).toBe("93.184.216.34");
    expect(validHttps.resolvedFamily).toBe(4);
  });
});
