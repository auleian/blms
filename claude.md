# BLMS — Blockchain-Based Land Management System

Final-year project, Makerere University, BSc Information Systems & Tech.
Supervisor: Dr. Emily Bagarukayo. Team lead: Aule Ian.
This file is the team handbook — read it first.

---

## 1. What we are building

A proof-of-concept web app that puts Uganda's land titling onto a blockchain to fight fraud, forged titles, and the opacity of the current UgNLIS. Scoped to **Wakiso District**.

Three features — **and only these three**:

1. **Land title creation** — a land owner submits parcel details + supporting documents → a government official approves → a Title smart contract mints an NFT-based title on-chain.
2. **Public verification** — anyone (no login) can search by title number or owner and see the full ownership history + audit trail, verified directly against the blockchain.
3. **Ownership transfer** — supports both full transfers and subdivisions (which mint a new NFT for the sub-parcel). Multi-party approval: buyer + seller + government official.

**Out of scope:** valuation, taxation, loan collateral, dispute resolution.

Authoritative source documents: `../documents/SRS.docx`, `../documents/SDD.docx`, `../documents/section_3_reviewing.docx-EB comments.docx` (proposal with supervisor comments).

---

## 2. Architecture (four-tier, per SDD §4.6)

```
┌──────────────────────────────────────────────────┐
│  Presentation     React + Vite + Web3 (ethers)   │
│                   MetaMask for wallet auth       │
│                   MUI for components             │
├──────────────────────────────────────────────────┤
│  Application      Node.js + Express              │
│                   JWT + MetaMask signature auth  │
│                   Sequelize ORM                  │
│                   Services: Auth, Title, Transfer│
├──────────────────────────────────────────────────┤
│  Blockchain       Solidity 0.8.28 + Hardhat      │
│                   Local Hardhat node (chainId    │
│                   31337) for development         │
│                   Contracts: Title, Transfer,    │
│                   Verification                   │
├──────────────────────────────────────────────────┤
│  Data             PostgreSQL (users, off-chain   │
│                   metadata, sessions, audit)     │
│                   Document store (IPFS — Sprint  │
│                   1 decision)                    │
└──────────────────────────────────────────────────┘
```

**Why we are not using the friend's Django repo:** it stores private keys server-side, uses Django templates instead of React, and signs transactions on the backend — which contradicts our SDD's MetaMask-wallet-as-identity model. We took its ideas (Solidity contract layout, parcel/user/transfer schemas, IPFS pattern) but rebuild on the SDD stack. See `../blockchain-land-management/` for reference only.

---

## 3. Repository layout

```
blms/
├── backend/      Node.js + Express API
│   ├── src/
│   │   └── index.js       app entry
│   ├── .env.example       copy → .env, fill in secrets
│   └── package.json
├── frontend/     React app (Vite)
│   ├── src/
│   └── package.json
├── contracts/    Hardhat project (Solidity)
│   ├── contracts/         .sol files
│   ├── scripts/           deploy + helper scripts
│   ├── test/              contract tests (mocha + chai)
│   ├── hardhat.config.cjs
│   └── package.json
├── .gitignore
└── claude.md     ← you are here
```

Each subproject has its own `package.json` and `node_modules`. They are independent so we can scale work in parallel.

---

## 4. One-time machine setup (read once)

This is configured already on Aule's machine. Each teammate must do this on their own machine.

### Required local software
| Tool | Version | Notes |
|---|---|---|
| Node.js | ≥ 20 LTS | check with `node -v` |
| npm | ≥ 10 | comes with Node |
| Git | latest | already installed |
| PostgreSQL | 14+ | for the data layer |
| MetaMask | browser ext | Chrome/Firefox/Brave |

### Optional but useful
- VS Code with extensions: ESLint, Prettier, Solidity (Juan Blanco), Tailwind CSS IntelliSense
- Postman / Thunder Client — API testing

### npm cache + global installs on D drive (Aule's machine policy)
We keep installs off the C drive to save space. Each teammate is free to set their own — but if you want the same setup:

```bash
mkdir -p D:/dev/blms-cache/npm-cache D:/dev/blms-cache/npm-global D:/dev/blms-cache/pip-cache
npm config set cache "D:\\dev\\blms-cache\\npm-cache" --global
npm config set prefix "D:\\dev\\blms-cache\\npm-global" --global
pip config set global.cache-dir "D:\\dev\\blms-cache\\pip-cache"
```

**Note:** `node_modules/` inside each subproject still lives in the project folder. Only npm's cache + globally installed CLIs go to D.

---

## 5. Getting the code running locally

```bash
# clone (once GitHub repo exists)
cd C:/path/to/your/dev/folder
git clone <repo-url> blms
cd blms

# install deps for each subproject (already done on Aule's machine)
cd backend && npm install
cd ../frontend && npm install
cd ../contracts && npm install

# spin up the local blockchain (terminal 1)
cd contracts && npm run node

# deploy contracts to it (terminal 2)
cd contracts && npm run deploy
# → copy the printed contract addresses into backend/.env

# sync ABIs into backend (run after every contract change)
cd backend && npm run sync-abis

# start backend (terminal 3)
cd backend
cp .env.example .env   # then edit it: DB password, JWT_SECRET, contract addrs
npm run dev            # → http://localhost:4000/health

# start frontend (terminal 4)
cd frontend && npm run dev   # → http://localhost:5173
```

---

## 6. Tech-stack cheat sheet

| Layer | Technology | What it gives us |
|---|---|---|
| Frontend framework | **React 18** + **Vite** | fast dev server, hot reload |
| Frontend routing | react-router-dom | page-based navigation |
| Frontend UI kit | MUI (Material-UI) | pre-built components, accessibility |
| Wallet connect | MetaMask + ethers.js v6 | user signs transactions in their own wallet |
| Backend runtime | Node.js | JS on server, shared types with FE |
| Backend framework | Express | REST API |
| Backend security | helmet, cors, bcryptjs, jsonwebtoken | OWASP basics |
| Backend ORM | Sequelize | maps PostgreSQL ↔ JS objects |
| File uploads | multer | for deeds, surveys, maps |
| Smart contracts | Solidity 0.8.28 | Title, Transfer, Verification |
| Contract dev | Hardhat 2 (LTS) | compile, test, deploy, local node |
| Contract libs | OpenZeppelin Contracts 5 | audited ERC-721 (NFT), AccessControl |
| Database | PostgreSQL | users, parcels, transactions, audit |
| Doc store | IPFS (Sprint 1 decision) | tamper-evident document hashes |
| Testing | Jest (backend), Mocha+Chai (contracts), Vitest (frontend) | unit + integration |

---

## 7. Sprint plan (from SDD §3.5)

Two-week sprints. Five members → split work across the three subprojects each sprint.

| Sprint | Window | Deliverables |
|---|---|---|
| **0 – Requirements** | already done (covered in proposal & SRS) | product backlog, user stories |
| **1 – Foundation** | done | ✅ Hardhat env + 3 contracts (Title, Transfer, Verification, 20 tests passing) <br>✅ Express + Sequelize wiring (6 ERD models, all associations) <br>✅ MetaMask SIWE-lite sign-in flow (5 tests passing) <br>✅ Public verification endpoint wired to chain <br>✅ React UI shell: NavBar, MetaMask connect, public Verify page, gated Dashboard, MUI theme |
| **2 – Core features** | done | ✅ Title creation end-to-end (LO submits draft + doc → gov approves & mints via MetaMask) <br>✅ Public verification page (no login) wired to VerificationContract <br>✅ Full transfer flow: initiate (seller) → approve (buyer + gov) → execute (anyone), all via MetaMask, off-chain mirror in SQLite/Postgres |
| **3 – Advanced** | done | ✅ Subdivision flow end-to-end (`SubdivisionContract` + multi-party approval; parent shrinks, sub-parcel minted as new NFT; both gain history entries) <br>✅ Public search (`/search`) — filter by title number / owner / village / district, paginated, only minted parcels exposed <br>✅ Gov dashboard polish — pending-action stat cards (titles / transfers / subdivisions) + lifetime activity counts, all click-through to the right queue |
| **4 – Refinement** | done | ✅ Multer error mapping (413/400 with helpful messages instead of opaque 500s) <br>✅ Frontend chain-id guard — auto-switches MetaMask to chain 31337, adds the network if missing <br>✅ `grant-gov-role` now grants on all three contracts (TitleRegistry + Transfer + Subdivision), not just one <br>✅ 14 backend tests passing (Auth × 5, Search × 7, Stats × 2) on in-memory SQLite + 29 contract tests <br>✅ Full API reference below |
| **Validation** | | UAT with 10 participants, polish, final demo |

**Sprint targets from SDD §3.5.3:**
- transaction confirmation < 1 minute
- page load < 3 seconds
- 20 concurrent users
- task success rate > 85%
- user satisfaction ≥ 3.5 / 5

---

## 8. Roles & where to start

We have three user roles in the system (per SDD):

- **Land Owner** — registers parcels, initiates transfers, views own titles.
- **Government Official** — approves registrations and transfers, audits records.
- **Public User / Buyer** — searches and verifies (no login); buyer flow connects wallet to initiate purchase.

(The friend's repo had a 4-role split with a Surveyor and Law Enforcement step. We are dropping those — they aren't in our SDD.)

---

## 9. Smart contracts we need to build (Sprint 1–3)

**TitleRegistry.sol** — ERC-721 NFT.
- `mintTitle(owner, titleNumber, sizeWei, sizeUnit, lat, lng, alt, village, docCid)` — only callable by gov-official role
- `getTitle(titleId)` → struct
- `ownerHistory(titleId)` → array
- `tokenURI(titleId)` → IPFS metadata

**TransferContract.sol** — multi-party approval state machine.
- `initiateTransfer(titleId, buyerAddr, priceWei)` — by current owner
- `approveAsBuyer(transferId)`
- `approveAsGovOfficial(transferId)`
- on third signature → calls TitleRegistry.transferFrom + records on-chain
- `initiateSubdivision(...)` — splits a title, mints a new NFT for the sub-parcel

**VerificationContract.sol** — read-only.
- `getOwnerHistory(titleNumber)`
- `verifyTitle(titleNumber)` → boolean + current owner
- (no state change, anyone can call)

Friend's `LandTitles.sol` is a useful starting reference but is **not** an NFT and has no role-based access control — we will rewrite using OpenZeppelin's ERC721 + AccessControl.

---

## 10. Conventions

- **Branching:** `main` (stable) ← `dev` ← `feature/<short-desc>`. PR into `dev`. Two reviewers before merge to `main`.
- **Commits:** present-tense, scoped — `feat(contracts): add subdivision`, `fix(backend): JWT expiry`, `docs(claude.md): clarify sprint 2`.
- **Code style:** Prettier defaults; ESLint via Vite/Express defaults. No tabs.
- **Solidity:** 0.8.24 only; always use OpenZeppelin where there's an audited equivalent; emit events on every state change.
- **Secrets:** never commit `.env`. Use `.env.example` as the template.
- **Env vars on Aule's machine:** D-drive is reserved for npm/pip caches; project lives on C.

---

## 11. Decisions made so far

- Stack matches the SDD (Node + React + Hardhat) — supervisor-approved direction.
- Friend's Django repo is **reference only**; we are not forking it.
- ESM modules (`"type": "module"`) on the backend.
- Hardhat local node is the dev chain (no separate Ganache install needed).
- ethers.js v6, not web3.js — better TypeScript support, cleaner API, current standard.
- Vite, not CRA — CRA is deprecated.
- MUI, not Tailwind — SDD specifies Material-UI.

If we change any of these, document the why in this file.

---

## 12. Where to put what

| Concern | Location |
|---|---|
| API route | `backend/src/routes/<feature>.js` |
| Sequelize model | `backend/src/models/<Entity>.js` |
| Service / business logic | `backend/src/services/<Feature>Service.js` |
| Smart contract | `contracts/contracts/<Name>.sol` |
| Contract test | `contracts/test/<Name>.test.js` |
| Deploy script | `contracts/scripts/deploy.js` |
| React page | `frontend/src/pages/<Page>.jsx` |
| React component | `frontend/src/components/<Component>.jsx` |
| Wallet / contract hook | `frontend/src/hooks/use<Thing>.js` |

---

## 13. Running the test suites

```bash
# Smart-contract tests — Solidity layer (29 tests)
cd contracts && npm test

# Backend tests — auth, search, stats, in-memory SQLite (14 tests)
cd backend && npm test
```

The backend tests force `DB_DIALECT=sqlite` + `DB_STORAGE=:memory:` so they don't touch your dev database. Add new tests under [backend/src/__tests__/](backend/src/__tests__/) and import the shared `setup.js` for a clean DB.

---

## 14. API reference

Base URL: `http://localhost:4000`. All `application/json` unless marked `multipart/form-data`. Authenticated endpoints require `Authorization: Bearer <jwt>`; the JWT is issued by `POST /api/auth/verify`.

### Public

| Method | Path | Body / query | Returns |
|---|---|---|---|
| `GET` | `/health` | — | `{ status, service }` |
| `POST` | `/api/auth/nonce` | `{ walletAddress }` | `{ nonce, expiresAt, message }` — sign `message` with the wallet |
| `POST` | `/api/auth/verify` | `{ walletAddress, signature }` | `{ token, user }` |
| `GET` | `/api/verify/title/:titleNumber` | — | `{ exists, tokenId, currentOwner, currentOwnerName, title, history[] }` — each history entry has `{ owner, ownerName, reason, timestamp }`; names resolved from profiles, `null` if the wallet has none (404 if unknown) |
| `GET` | `/api/search/titles` | `?titleNumber=&owner=&village=&district=&limit=&offset=` | `{ total, limit, offset, results: LandParcel[] }` (only `MINTED`). Each result includes `ownerName` (null if unset). `owner` filter accepts a **name** or a wallet address. |

### Authenticated — any role

| Method | Path | Body | Notes |
|---|---|---|---|
| `GET` | `/api/auth/me` | — | current user profile (`fullName`, `email`, `phone`, `nin`, `poBox`, `hasNationalId`, …) |
| `PATCH` | `/api/profile` | `multipart/form-data`: `firstName`, `lastName`, `email`, `phone`, `nin`, `poBox` + optional `nationalId` file | updates own profile; returns the updated profile |
| `GET` | `/api/profile/:wallet/national-id` | — | streams the National ID scan; only the owner themselves or a `GOV_OFFICIAL` (403 otherwise, 404 if none) |
| `POST` | `/api/titles` | `multipart/form-data`: parcel fields + `applicationType` (`FREEHOLD`\|`LEASEHOLD`\|`CONVERSION`) + document files | creates a `DRAFT` parcel. Files (≤10 MB each, PDF/PNG/JPG/WebP) by field: `surveyReport` (req), `applicationForm` (req), `committeeReport` (req for `CONVERSION`), `transferForms` (optional). `documentCid` is a hash of the whole bundle. |
| `GET` | `/api/titles/mine` | — | parcels owned by the auth wallet, each with its `documents[]` |
| `GET` | `/api/titles/:id` | — | full parcel incl. `documents[]` |
| `GET` | `/api/titles/:id/documents/:docType` | — | streamed attachment (owner or any gov); `docType` ∈ `SURVEY_DEED_PLAN`\|`APPLICATION_FORM`\|`COMMITTEE_REPORT`\|`TRANSFER_FORMS` |
| `POST` | `/api/transfers` | `{ transferId, txHash }` | mirror after on-chain `initiateTransfer` |
| `PATCH` | `/api/transfers/:id/sync` | `{ txHash? }` | re-read chain state into mirror |
| `GET` | `/api/transfers/mine` | — | transfers where wallet is buyer or seller |
| `GET` | `/api/transfers/:id` | — | one transfer |
| `POST` | `/api/subdivisions` | `{ subdivisionId, txHash }` | mirror after on-chain `initiateSubdivision` |
| `PATCH` | `/api/subdivisions/:id/sync` | `{ txHash? }` | re-read chain state |
| `GET` | `/api/subdivisions/mine` | — | subdivisions where wallet is buyer or seller |
| `GET` | `/api/subdivisions/:id` | — | one subdivision |

### Authenticated — `GOV_OFFICIAL` only

| Method | Path | Body | Notes |
|---|---|---|---|
| `GET` | `/api/titles/pending` | — | `DRAFT` queue |
| `PATCH` | `/api/titles/:id/minted` | `{ tokenId, txHash, blockNumber? }` | record a successful on-chain mint |
| `PATCH` | `/api/titles/:id/reject` | `{ reason? }` | reject a draft |
| `GET` | `/api/transfers/pending-gov` | — | transfers waiting on gov approval |
| `GET` | `/api/subdivisions/pending-gov` | — | subdivisions waiting on gov approval |
| `GET` | `/api/stats/gov` | — | counts of pending + lifetime activity |

Role gate: a wallet becomes `GOV_OFFICIAL` in our DB when it holds the on-chain `GOV_OFFICIAL_ROLE` on `TitleRegistry` *at sign-in time* (chain is the source of truth). Promote a wallet on **all three** contracts in one shot:

```bash
cd contracts
TITLE_CONTRACT_ADDRESS=0x... \
TRANSFER_CONTRACT_ADDRESS=0x... \
SUBDIVISION_CONTRACT_ADDRESS=0x... \
GRANT_TO=0x... \
npx hardhat run scripts/grant-gov-role.js --network localhost
```

### Standard error shape

```json
{ "error": "human-readable message", "code": "OPTIONAL_CODE" }
```

Multer errors: `413` (`LIMIT_FILE_SIZE`), `400` (`LIMIT_UNEXPECTED_FILE`, `LIMIT_FILE_COUNT`).
Auth: `401` for missing / expired tokens, `403` for role-gated endpoints called by the wrong role.
Validation: `400` (e.g. invalid wallet, missing required field, duplicate title number).

---

## 15. Open questions for the team / supervisor (was §13)

- Confirm IPFS host: self-hosted node (more setup) vs Pinata / web3.storage (free tier, easier)?
- Do we need an off-chain "draft title" concept before gov-official approval, or do we only mint after approval (cheaper, simpler)?
- For subdivision: do we burn the original NFT and mint two new ones, or keep the original and mint one new? (Affects audit history.)

Bring these to the next sprint review.
