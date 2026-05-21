import dotenv from "dotenv";
dotenv.config();

const required = (name, fallback) => {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === "") throw new Error(`Missing env var: ${name}`);
  return v;
};

export const env = {
  port: Number(process.env.PORT ?? 4000),
  nodeEnv: process.env.NODE_ENV ?? "development",

  db: {
    dialect: process.env.DB_DIALECT ?? "postgres", // postgres | sqlite
    host: process.env.DB_HOST ?? "localhost",
    port: Number(process.env.DB_PORT ?? 5432),
    name: process.env.DB_NAME ?? "blms",
    user: process.env.DB_USER ?? "postgres",
    password: process.env.DB_PASSWORD ?? "",
    storage: process.env.DB_STORAGE ?? "./dev.sqlite", // sqlite-only
    logging: process.env.DB_LOGGING === "true",
  },

  jwt: {
    secret: required("JWT_SECRET", "dev-only-secret-change-me"),
    expiresIn: process.env.JWT_EXPIRES_IN ?? "24h",
  },

  nonce: {
    ttlSeconds: Number(process.env.NONCE_TTL_SECONDS ?? 300),
  },

  chain: {
    rpcUrl: process.env.RPC_URL ?? "http://127.0.0.1:8545",
    chainId: Number(process.env.CHAIN_ID ?? 31337),
    addresses: {
      title: process.env.TITLE_CONTRACT_ADDRESS ?? "",
      transfer: process.env.TRANSFER_CONTRACT_ADDRESS ?? "",
      subdivision: process.env.SUBDIVISION_CONTRACT_ADDRESS ?? "",
      verification: process.env.VERIFICATION_CONTRACT_ADDRESS ?? "",
    },
    // Private key the backend uses to sign submitKinQuorum on chain.
    // The matching address must hold KIN_RELAYER_ROLE on TransferContract.
    // Dev-only; production deployments should keep this in a KMS / HSM.
    relayerPrivateKey: process.env.KIN_RELAYER_PRIVATE_KEY ?? "",
  },

  sms: {
    // "console" (default) logs OTPs to stdout. "http" POSTs to a configured
    // gateway endpoint (capcom6/android-sms-gateway, etc).
    driver:   process.env.SMS_GATEWAY_DRIVER   ?? "console",
    httpUrl:  process.env.SMS_GATEWAY_HTTP_URL ?? "",
    httpAuth: process.env.SMS_GATEWAY_HTTP_AUTH ?? "", // e.g. "Basic <base64>"
    // Shared secret the gateway must put in `X-Inbound-Secret` when posting
    // kin replies to /api/sms-gateway/inbound. Empty string disables the
    // check (dev convenience). Set in any non-toy deployment.
    inboundSecret: process.env.SMS_GATEWAY_INBOUND_SECRET ?? "",
  },

  verifySms: {
    // Salt mixed into NIN-4 hashes stored in verify_audit_log. Without a
    // pepper, an attacker who exfiltrated the DB could brute-force the
    // hash space (10,000 NIN-4 values) trivially. The pepper makes that
    // attack require *also* compromising the backend's env.
    nin4Pepper: process.env.NIN_4_HASH_PEPPER ?? "blms-dev-pepper-CHANGE-ME",
    // Citizen-facing hotline appended to the lockout-alert SMS we send to
    // a title's owner when their title is being attacked.
    hotline: process.env.BLMS_HOTLINE ?? "0800-BLMS-XX",
  },
};
