import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { DomainError } from "@/lib/errors";

/*
 * O endereço de e-mail e o de arquivos são digitados por quem administra a rede.
 * Em produção, não podem apontar para a máquina ou a rede interna do servidor.
 */
const internal = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.168.0.0", 16],
] as const) {
  internal.addSubnet(network, prefix, "ipv4");
}
internal.addAddress("::", "ipv6");
internal.addAddress("::1", "ipv6");
internal.addSubnet("fc00::", 7, "ipv6");
internal.addSubnet("fe80::", 10, "ipv6");

export function isInternalAddress(address: string) {
  return internal.check(address, isIP(address) === 6 ? "ipv6" : "ipv4");
}

export async function assertPublicHost(host: string) {
  if (process.env.NODE_ENV !== "production") return;
  if (process.env.ALLOW_PRIVATE_SERVICE_HOSTS === "true") return;
  const addresses = await lookup(host.replace(/^\[|\]$/g, ""), { all: true }).catch(() => []);
  if (addresses.length === 0) {
    throw new DomainError("invalid_host", "Endereço não encontrado.");
  }
  if (addresses.some(({ address }) => isInternalAddress(address))) {
    throw new DomainError("invalid_host", "Endereço da rede interna não é permitido.");
  }
}
