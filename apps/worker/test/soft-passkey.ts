/**
 * A software passkey for tests (#254): one ES256 key pair that answers WebAuthn registration and
 * authentication options the way a platform authenticator does (user present and verified,
 * attestation "none"). Its responses go through `@asafarim/app-auth`'s real verification
 * (`@simplewebauthn/server`). The few CBOR shapes WebAuthn needs are encoded by hand, so the test
 * needs no CBOR library.
 */
import { createHash, createSign, generateKeyPairSync, randomBytes } from "node:crypto";

const UP = 0x01;
const UV = 0x04;
const AT = 0x40;

/** CBOR head: major type `major`, argument `n` (n < 65536). */
function head(major: number, n: number): Buffer {
  if (n < 24) return Buffer.from([(major << 5) | n]);
  if (n < 256) return Buffer.from([(major << 5) | 24, n]);
  const b = Buffer.alloc(3);
  b[0] = (major << 5) | 25;
  b.writeUInt16BE(n, 1);
  return b;
}
const int = (n: number) => (n >= 0 ? head(0, n) : head(1, -1 - n));
const bytes = (b: Uint8Array) => Buffer.concat([head(2, b.length), Buffer.from(b)]);
const text = (s: string) => Buffer.concat([head(3, Buffer.byteLength(s)), Buffer.from(s)]);
const map = (entries: readonly (readonly [Buffer, Buffer])[]) =>
  Buffer.concat([head(5, entries.length), ...entries.flat()]);

export interface SoftPasskey {
  /** base64url */
  readonly credentialId: string;
  /** COSE_Key bytes. */
  readonly publicKey: Buffer;
  /** An authentication response for these options (`/passkey/login/options`, `/passkey/confirm/options`). */
  assert(options: { challenge: string }): Record<string, unknown>;
  /** A registration response for these options (`/passkey/register/options`). */
  attest(options: { challenge: string }): Record<string, unknown>;
}

export function softPasskey(origin: string): SoftPasskey {
  const rpIdHash = createHash("sha256").update(new URL(origin).hostname).digest();
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const jwk = publicKey.export({ format: "jwk" });
  const cose = map([
    [int(1), int(2)], // kty: EC2
    [int(3), int(-7)], // alg: ES256
    [int(-1), int(1)], // crv: P-256
    [int(-2), bytes(Buffer.from(jwk.x ?? "", "base64url"))],
    [int(-3), bytes(Buffer.from(jwk.y ?? "", "base64url"))],
  ]);
  const rawId = randomBytes(16);
  const credentialId = rawId.toString("base64url");
  let counter = 0;

  const authData = (flags: number, attested: Buffer = Buffer.alloc(0)) => {
    counter += 1;
    const c = Buffer.alloc(4);
    c.writeUInt32BE(counter);
    return Buffer.concat([rpIdHash, Buffer.from([flags]), c, attested]);
  };
  const clientData = (type: string, challenge: string) =>
    Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false }));
  const b64 = (b: Buffer) => b.toString("base64url");

  return {
    credentialId,
    publicKey: cose,
    assert({ challenge }) {
      const ad = authData(UP | UV);
      const cd = clientData("webauthn.get", challenge);
      const signature = createSign("sha256")
        .update(Buffer.concat([ad, createHash("sha256").update(cd).digest()]))
        .sign(privateKey);
      return {
        id: credentialId,
        rawId: credentialId,
        type: "public-key",
        response: {
          authenticatorData: b64(ad),
          clientDataJSON: b64(cd),
          signature: b64(signature),
        },
        clientExtensionResults: {},
      };
    },
    attest({ challenge }) {
      const len = Buffer.alloc(2);
      len.writeUInt16BE(rawId.length);
      const ad = authData(UP | UV | AT, Buffer.concat([Buffer.alloc(16), len, rawId, cose]));
      const attestationObject = map([
        [text("fmt"), text("none")],
        [text("attStmt"), map([])],
        [text("authData"), bytes(ad)],
      ]);
      return {
        id: credentialId,
        rawId: credentialId,
        type: "public-key",
        response: {
          attestationObject: b64(attestationObject),
          clientDataJSON: b64(clientData("webauthn.create", challenge)),
          transports: ["internal"],
        },
        clientExtensionResults: {},
      };
    },
  };
}
