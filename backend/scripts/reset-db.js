// Reset the off-chain mirror database to a clean, empty state.
//
// Use this whenever the Hardhat node is restarted/redeployed: the in-memory
// chain forgets all NFTs/transfers/subdivisions, but this DB keeps the old
// rows — so they drift apart and on-chain calls revert with UnknownToken /
// UnknownSubdivision. Wiping the mirror puts both back in sync.
//
//   cd backend && npm run reset-db
//
// Tip: stop the dev server first (`npm run dev`) so it isn't holding the
// SQLite file open, then start it again afterwards.
import { sequelize } from "../src/models/index.js"; // importing registers all models + associations

async function main() {
  await sequelize.authenticate();
  console.log(`Resetting database (${sequelize.getDialect()})…`);
  await sequelize.sync({ force: true }); // drop every table, recreate empty from models
  console.log("Done — all tables dropped and recreated empty.");
  console.log("Users will be recreated automatically as wallets sign in again.");
  await sequelize.close();
}

main().catch((err) => {
  console.error("Reset failed:", err.message);
  process.exitCode = 1;
});
