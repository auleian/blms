// Grant GOV_OFFICIAL_ROLE on TitleRegistry + SubdivisionContract.
//
// As of the SELL redesign, TransferContract no longer uses a single
// GOV_OFFICIAL_ROLE — it has separate COMPLIANCE_OFFICER_ROLE and
// COMMITTING_OFFICER_ROLE that must be granted to *different* humans.
// Use scripts/grant-transfer-roles.js for those.
//
// Usage:
//   TITLE_CONTRACT_ADDRESS=0x... \
//   SUBDIVISION_CONTRACT_ADDRESS=0x... \
//   GRANT_TO=0x... \
//   npx hardhat run scripts/grant-gov-role.js --network localhost
//
// Either contract address may be omitted and that contract is skipped.
const hre = require("hardhat");

async function grantOn(name, address, grantTo, signer) {
  if (!address) {
    console.log(`(skipped ${name} — no address provided)`);
    return;
  }
  const contract = await hre.ethers.getContractAt(name, address, signer);
  const role = await contract.GOV_OFFICIAL_ROLE();
  if (await contract.hasRole(role, grantTo)) {
    console.log(`${name}: ${grantTo} already has GOV_OFFICIAL_ROLE`);
    return;
  }
  const tx = await contract.grantRole(role, grantTo);
  await tx.wait();
  console.log(`${name}: granted GOV_OFFICIAL_ROLE → ${grantTo}`);
}

async function main() {
  const grantTo = process.env.GRANT_TO;
  if (!grantTo) throw new Error("Set GRANT_TO=0x...");

  const [admin] = await hre.ethers.getSigners();
  console.log(`Admin: ${admin.address}`);

  await grantOn("TitleRegistry",       process.env.TITLE_CONTRACT_ADDRESS,       grantTo, admin);
  await grantOn("SubdivisionContract", process.env.SUBDIVISION_CONTRACT_ADDRESS, grantTo, admin);
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
