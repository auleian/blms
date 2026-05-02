// Grant the three TransferContract roles for the SELL redesign.
//
// COMPLIANCE_OFFICER_ROLE  — signs step 3 (fees + constraints)
// COMMITTING_OFFICER_ROLE  — signs step 6 (final commit)
// KIN_RELAYER_ROLE          — backend key submitting kin quorum proofs
//
// COMPLIANCE and COMMITTING MUST be different addresses for separation of
// duties to mean anything. The contract enforces this at runtime as well.
//
// Usage:
//   TRANSFER_CONTRACT_ADDRESS=0x... \
//   COMPLIANCE_TO=0x... \
//   COMMITTING_TO=0x... \
//   RELAYER_TO=0x... \
//   npx hardhat run scripts/grant-transfer-roles.js --network localhost
//
// Any of COMPLIANCE_TO / COMMITTING_TO / RELAYER_TO may be omitted and that
// role is left untouched.
const hre = require("hardhat");

async function grantRole(contract, roleConst, label, grantTo) {
  if (!grantTo) {
    console.log(`(skipped ${label} — no address provided)`);
    return;
  }
  const role = await contract[roleConst]();
  if (await contract.hasRole(role, grantTo)) {
    console.log(`${label}: ${grantTo} already has the role`);
    return;
  }
  const tx = await contract.grantRole(role, grantTo);
  await tx.wait();
  console.log(`${label}: granted → ${grantTo}`);
}

async function main() {
  const transferAddr = process.env.TRANSFER_CONTRACT_ADDRESS;
  if (!transferAddr) throw new Error("Set TRANSFER_CONTRACT_ADDRESS=0x...");

  const compliance = process.env.COMPLIANCE_TO;
  const committing = process.env.COMMITTING_TO;
  const relayer    = process.env.RELAYER_TO;

  if (compliance && committing && compliance.toLowerCase() === committing.toLowerCase()) {
    throw new Error(
      "COMPLIANCE_TO and COMMITTING_TO must be different addresses (separation of duties)."
    );
  }

  const [admin] = await hre.ethers.getSigners();
  console.log(`Admin: ${admin.address}`);
  console.log(`TransferContract: ${transferAddr}\n`);

  const contract = await hre.ethers.getContractAt("TransferContract", transferAddr, admin);

  await grantRole(contract, "COMPLIANCE_OFFICER_ROLE", "COMPLIANCE_OFFICER_ROLE", compliance);
  await grantRole(contract, "COMMITTING_OFFICER_ROLE", "COMMITTING_OFFICER_ROLE", committing);
  await grantRole(contract, "KIN_RELAYER_ROLE",        "KIN_RELAYER_ROLE",        relayer);
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
