import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { ethers } from "ethers";
import { User, ROLES } from "../models/User.js";
import { env } from "../config/env.js";
import { contracts } from "../config/chain.js";
import { publicUser } from "./userView.js";

// Returns ROLES.GOV_OFFICIAL if the wallet has the on-chain GOV_OFFICIAL_ROLE,
// otherwise ROLES.LAND_OWNER. Falls back to LAND_OWNER if the chain is unreachable.
async function resolveRoleFromChain(walletAddress) {
  try {
    if (!env.chain.addresses.title) return ROLES.LAND_OWNER;
    const registry = contracts.title;
    const govRole = await registry.GOV_OFFICIAL_ROLE();
    const isGov = await registry.hasRole(govRole, walletAddress);
    return isGov ? ROLES.GOV_OFFICIAL : ROLES.LAND_OWNER;
  } catch {
    return ROLES.LAND_OWNER;
  }
}

const isAddress = (a) => typeof a === "string" && /^0x[a-fA-F0-9]{40}$/.test(a);
const lower = (a) => a.toLowerCase();

function buildMessage({ walletAddress, nonce, expiresAt }) {
  return [
    "BLMS — Sign in to your land management account.",
    "",
    `Wallet: ${walletAddress}`,
    `Nonce:  ${nonce}`,
    `Expires: ${expiresAt.toISOString()}`,
    "",
    "Signing this message proves you control this wallet. It does not authorise any transaction or transfer of value.",
  ].join("\n");
}

export const AuthService = {
  /** Issue (or rotate) a sign-in nonce for `walletAddress`. */
  async issueNonce(walletAddress) {
    if (!isAddress(walletAddress)) throw Object.assign(new Error("Invalid wallet address"), { status: 400 });
    const wallet = lower(walletAddress);

    const nonce = crypto.randomBytes(16).toString("hex");
    const expiresAt = new Date(Date.now() + env.nonce.ttlSeconds * 1000);

    const [user] = await User.findOrCreate({
      where: { walletAddress: wallet },
      defaults: { walletAddress: wallet, role: ROLES.LAND_OWNER, nonce, nonceExpiresAt: expiresAt },
    });
    user.nonce = nonce;
    user.nonceExpiresAt = expiresAt;
    await user.save();

    return { nonce, expiresAt, message: buildMessage({ walletAddress: wallet, nonce, expiresAt }) };
  },

  /** Verify the signature against the stored nonce; if valid, return JWT + user. */
  async verifySignature({ walletAddress, signature }) {
    if (!isAddress(walletAddress)) throw Object.assign(new Error("Invalid wallet address"), { status: 400 });
    if (typeof signature !== "string" || !signature.startsWith("0x")) {
      throw Object.assign(new Error("Invalid signature"), { status: 400 });
    }
    const wallet = lower(walletAddress);

    const user = await User.findOne({ where: { walletAddress: wallet } });
    if (!user || !user.nonce || !user.nonceExpiresAt) {
      throw Object.assign(new Error("No active sign-in challenge — request a nonce first"), { status: 400 });
    }
    if (user.nonceExpiresAt.getTime() < Date.now()) {
      throw Object.assign(new Error("Nonce expired — request a new one"), { status: 401 });
    }

    const message = buildMessage({ walletAddress: wallet, nonce: user.nonce, expiresAt: user.nonceExpiresAt });
    let recovered;
    try {
      recovered = ethers.verifyMessage(message, signature);
    } catch {
      throw Object.assign(new Error("Signature could not be recovered"), { status: 401 });
    }
    if (lower(recovered) !== wallet) {
      throw Object.assign(new Error("Signature does not match wallet"), { status: 401 });
    }

    // single-use nonce + role re-sync from chain (chain is source of truth)
    user.nonce = null;
    user.nonceExpiresAt = null;
    user.role = await resolveRoleFromChain(wallet);
    await user.save();

    const token = jwt.sign(
      { sub: user.walletAddress, role: user.role },
      env.jwt.secret,
      { expiresIn: env.jwt.expiresIn }
    );
    return { token, user: publicUser(user) };
  },

  async getMe(walletAddress) {
    const user = await User.findOne({ where: { walletAddress: lower(walletAddress) } });
    return user ? publicUser(user) : null;
  },
};
