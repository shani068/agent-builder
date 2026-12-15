import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import ipaddr from "ipaddr.js";

function isPublic(address: string) {
  const ip = ipaddr.parse(address);
  return ip.range() === "unicast" &&
    (ip.kind() === "ipv4" || ip.match(ipaddr.IPv6.parse("2000::"), 3));
}

// Pin the connection to a checked address. Keep the original hostname for TLS
// and Host, and never forward custom headers to a redirect target.
export async function publicRequest(
  url: URL,
  method: string,
  headers: Record<string, string>,
  body: string | undefined,
  signal: AbortSignal,
) {
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new Error("Expected an HTTP or HTTPS URL without credentials.");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = await lookup(host, { all: true });
  if (!addresses.length || !addresses.every(({ address }) => isPublic(address))) {
    throw new Error("Custom tools require a public endpoint.");
  }

  const request = url.protocol === "https:" ? https.request : http.request;
  return new Promise<string>((resolve, reject) => {
    const req = request(url, {
      agent: false,
      method,
      headers,
      signal,
      family: addresses[0].family,
      servername: isIP(host) ? undefined : host,
      lookup: (_, __, callback) => callback(null, addresses[0].address, addresses[0].family),
    }, (response) => {
      const status = response.statusCode ?? 0;
      if (status < 200 || status >= 300) {
        response.destroy();
        resolve(`Request failed with status ${status}`);
        return;
      }
      let text = "";
      response.setEncoding("utf8");
      response.on("data", (chunk: string) => {
        text += chunk;
        if (text.length >= 8000) {
          resolve(text.slice(0, 8000));
          response.destroy();
        }
      });
      response.on("end", () => resolve(text));
      response.on("error", reject);
    });
    req.on("error", reject);
    req.end(body);
  });
}
