import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ethers } from "ethers";
import { env } from "./env.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const abiDir = path.resolve(__dirname, "../abi");

function loadAbi(name) {
  const file = path.join(abiDir, `${name}.json`);
  if (!fs.existsSync(file)) {
    throw new Error(`ABI not found: ${file}. Run \`npm run sync-abis\` after compiling contracts.`);
  }
  return JSON.parse(fs.readFileSync(file, "utf8")).abi;
}

let _provider;
export function getProvider() {
  if (!_provider) _provider = new ethers.JsonRpcProvider(env.chain.rpcUrl);
  return _provider;
}

let _relayer;
export function getRelayerWallet() {
  if (!_relayer) {
    if (!env.chain.relayerPrivateKey) {
      throw new Error("KIN_RELAYER_PRIVATE_KEY not configured in backend/.env");
    }
    _relayer = new ethers.Wallet(env.chain.relayerPrivateKey, getProvider());
  }
  return _relayer;
}

export function contract(name, address) {
  if (!address) throw new Error(`No address configured for contract ${name}`);
  return new ethers.Contract(address, loadAbi(name), getProvider());
}

export function contractWithRelayer(name, address) {
  if (!address) throw new Error(`No address configured for contract ${name}`);
  return new ethers.Contract(address, loadAbi(name), getRelayerWallet());
}

export const contracts = {
  get title() { return contract("TitleRegistry",        env.chain.addresses.title); },
  get transfer() { return contract("TransferContract",  env.chain.addresses.transfer); },
  get subdivision() { return contract("SubdivisionContract", env.chain.addresses.subdivision); },
  get verification() { return contract("VerificationContract", env.chain.addresses.verification); },
};

// Writable bindings — only call these for backend-signed actions like
// submitKinQuorum, where the backend itself is acting as the relayer.
export const writableContracts = {
  get transferAsRelayer() {
    return contractWithRelayer("TransferContract", env.chain.addresses.transfer);
  },
};
