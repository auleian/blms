const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("TransferContract — six-step funnel", function () {
  const SQM = 0;
  const TITLE_NUMBER = "WKS-2024-100";
  const KIN_RECEIPT_A = ethers.keccak256(ethers.toUtf8Bytes("kin-A-AGREED-OTP1"));
  const KIN_RECEIPT_B = ethers.keccak256(ethers.toUtf8Bytes("kin-B-AGREED-OTP2"));
  const KIN_RECEIPTS = [KIN_RECEIPT_A, KIN_RECEIPT_B];
  const KIN_ROOT = ethers.keccak256(ethers.toUtf8Bytes("kin-receipts-root-v1"));

  async function setup() {
    const [admin, compliance, committing, otherCommitting, relayer, seller, buyer, stranger] =
      await ethers.getSigners();

    const Registry = await ethers.getContractFactory("TitleRegistry");
    const registry = await Registry.deploy(admin.address);
    await registry.waitForDeployment();

    const Transfer = await ethers.getContractFactory("TransferContract");
    const xfer = await Transfer.deploy(await registry.getAddress(), admin.address);
    await xfer.waitForDeployment();

    // wire roles
    const govRole = await registry.GOV_OFFICIAL_ROLE();
    await registry.connect(admin).grantRole(govRole, admin.address); // admin can mint
    const xferRegistryRole = await registry.TRANSFER_CONTRACT_ROLE();
    await registry.connect(admin).grantRole(xferRegistryRole, await xfer.getAddress());

    const COMPLIANCE = await xfer.COMPLIANCE_OFFICER_ROLE();
    const COMMITTING = await xfer.COMMITTING_OFFICER_ROLE();
    const RELAYER    = await xfer.KIN_RELAYER_ROLE();

    await xfer.connect(admin).grantRole(COMPLIANCE, compliance.address);
    await xfer.connect(admin).grantRole(COMMITTING, committing.address);
    await xfer.connect(admin).grantRole(COMMITTING, otherCommitting.address);
    await xfer.connect(admin).grantRole(RELAYER,    relayer.address);

    // mint a title to seller
    await registry
      .connect(admin)
      .mintTitle(seller.address, TITLE_NUMBER, 50_000, SQM, 327500n, 32_5800000n, 1_200_000n, "Kira", "QmCid");

    return { registry, xfer, admin, compliance, committing, otherCommitting, relayer, seller, buyer, stranger };
  }

  /**
   * Walk a transfer up to a chosen target step. Returns the lockHash if the
   * walk reached or passed step 5.
   */
  async function walkTo(ctx, targetStep) {
    const transferId = 1n;
    const ETH_1 = ethers.parseEther("1");

    if (targetStep >= 1) await ctx.xfer.connect(ctx.seller).initiateTransfer(1, ctx.buyer.address, ETH_1);
    if (targetStep >= 2) await ctx.xfer.connect(ctx.buyer).approveAsBuyer(transferId);
    if (targetStep >= 3) await ctx.xfer.connect(ctx.compliance).markCompliancePassed(transferId);
    if (targetStep >= 4) await ctx.xfer.connect(ctx.relayer).submitKinQuorum(transferId, KIN_ROOT, KIN_RECEIPTS);
    if (targetStep >= 5) await ctx.xfer.connect(ctx.seller).confirmAsOwner(transferId);
    if (targetStep >= 5) {
      const t = await ctx.xfer.getTransfer(transferId);
      return { transferId, lockHash: t.lockHash };
    }
    return { transferId };
  }

  // --------------------------------------------------- step 1: initiate

  it("only the current owner can initiate", async () => {
    const ctx = await setup();
    await expect(
      ctx.xfer.connect(ctx.stranger).initiateTransfer(1, ctx.buyer.address, ethers.parseEther("1"))
    ).to.be.revertedWithCustomError(ctx.xfer, "NotSeller");
  });

  it("rejects selling to self", async () => {
    const ctx = await setup();
    await expect(
      ctx.xfer.connect(ctx.seller).initiateTransfer(1, ctx.seller.address, 0)
    ).to.be.revertedWithCustomError(ctx.xfer, "CannotSellToSelf");
  });

  it("blocks a second active transfer for the same token", async () => {
    const ctx = await setup();
    await ctx.xfer.connect(ctx.seller).initiateTransfer(1, ctx.buyer.address, 0);
    await expect(
      ctx.xfer.connect(ctx.seller).initiateTransfer(1, ctx.stranger.address, 0)
    ).to.be.revertedWithCustomError(ctx.xfer, "AlreadyActive");
  });

  // --------------------------------------------------- step 2: buyer

  it("non-buyer cannot approve as buyer", async () => {
    const ctx = await setup();
    await walkTo(ctx, 1);
    await expect(
      ctx.xfer.connect(ctx.stranger).approveAsBuyer(1)
    ).to.be.revertedWithCustomError(ctx.xfer, "NotBuyer");
  });

  it("buyer approve advances state to BuyerApproved", async () => {
    const ctx = await setup();
    await walkTo(ctx, 2);
    const t = await ctx.xfer.getTransfer(1);
    expect(t.status).to.equal(2); // BuyerApproved
    expect(t.buyerApproved).to.equal(true);
  });

  // --------------------------------------------------- step 3: compliance

  it("compliance step requires COMPLIANCE_OFFICER_ROLE", async () => {
    const ctx = await setup();
    await walkTo(ctx, 2);
    await expect(
      ctx.xfer.connect(ctx.stranger).markCompliancePassed(1)
    ).to.be.revertedWithCustomError(ctx.xfer, "AccessControlUnauthorizedAccount");
  });

  it("compliance step requires BuyerApproved state", async () => {
    const ctx = await setup();
    await walkTo(ctx, 1); // only Initiated
    await expect(
      ctx.xfer.connect(ctx.compliance).markCompliancePassed(1)
    ).to.be.revertedWithCustomError(ctx.xfer, "WrongState");
  });

  it("compliance step records the officer's address", async () => {
    const ctx = await setup();
    await walkTo(ctx, 3);
    const t = await ctx.xfer.getTransfer(1);
    expect(t.complianceOfficer).to.equal(ctx.compliance.address);
    expect(t.compliancePassed).to.equal(true);
  });

  // --------------------------------------------------- step 4: kin quorum

  it("kin quorum step requires KIN_RELAYER_ROLE", async () => {
    const ctx = await setup();
    await walkTo(ctx, 3);
    await expect(
      ctx.xfer.connect(ctx.stranger).submitKinQuorum(1, KIN_ROOT, KIN_RECEIPTS)
    ).to.be.revertedWithCustomError(ctx.xfer, "AccessControlUnauthorizedAccount");
  });

  it("kin quorum step requires CompliancePassed state", async () => {
    const ctx = await setup();
    await walkTo(ctx, 2);
    await expect(
      ctx.xfer.connect(ctx.relayer).submitKinQuorum(1, KIN_ROOT, KIN_RECEIPTS)
    ).to.be.revertedWithCustomError(ctx.xfer, "WrongState");
  });

  it("kin quorum step records receipts root and emits event", async () => {
    const ctx = await setup();
    await walkTo(ctx, 3);
    await expect(ctx.xfer.connect(ctx.relayer).submitKinQuorum(1, KIN_ROOT, KIN_RECEIPTS))
      .to.emit(ctx.xfer, "TransferKinQuorumMet").withArgs(1, KIN_ROOT);
    const t = await ctx.xfer.getTransfer(1);
    expect(t.kinReceiptsRoot).to.equal(KIN_ROOT);
  });

  it("kin quorum emits one KinReceiptLogged event per per-kin receipt hash", async () => {
    const ctx = await setup();
    await walkTo(ctx, 3);
    const tx = await ctx.xfer.connect(ctx.relayer).submitKinQuorum(1, KIN_ROOT, KIN_RECEIPTS);
    await expect(tx).to.emit(ctx.xfer, "KinReceiptLogged").withArgs(1, KIN_RECEIPT_A);
    await expect(tx).to.emit(ctx.xfer, "KinReceiptLogged").withArgs(1, KIN_RECEIPT_B);
  });

  it("kin quorum step accepts an empty receipts array (degenerate but legal)", async () => {
    const ctx = await setup();
    await walkTo(ctx, 3);
    await expect(ctx.xfer.connect(ctx.relayer).submitKinQuorum(1, KIN_ROOT, []))
      .to.emit(ctx.xfer, "TransferKinQuorumMet").withArgs(1, KIN_ROOT);
  });

  // --------------------------------------------------- step 5: owner confirm

  it("only seller can confirm as owner", async () => {
    const ctx = await setup();
    await walkTo(ctx, 4);
    await expect(
      ctx.xfer.connect(ctx.stranger).confirmAsOwner(1)
    ).to.be.revertedWithCustomError(ctx.xfer, "NotSeller");
  });

  it("owner confirm requires KinQuorumMet state", async () => {
    const ctx = await setup();
    await walkTo(ctx, 3);
    await expect(
      ctx.xfer.connect(ctx.seller).confirmAsOwner(1)
    ).to.be.revertedWithCustomError(ctx.xfer, "WrongState");
  });

  it("owner confirm computes and stores lockHash, emits TransferLocked", async () => {
    const ctx = await setup();
    await walkTo(ctx, 4);
    await expect(ctx.xfer.connect(ctx.seller).confirmAsOwner(1))
      .to.emit(ctx.xfer, "TransferLocked");
    const t = await ctx.xfer.getTransfer(1);
    expect(t.lockHash).to.not.equal(ethers.ZeroHash);
    expect(t.status).to.equal(5); // OwnerConfirmed

    // previewLockHash should match the stored one
    expect(await ctx.xfer.previewLockHash(1)).to.equal(t.lockHash);
  });

  // --------------------------------------------------- step 6: commit

  it("commit requires COMMITTING_OFFICER_ROLE", async () => {
    const ctx = await setup();
    const { lockHash } = await walkTo(ctx, 5);
    await expect(
      ctx.xfer.connect(ctx.stranger).commitTransfer(1, lockHash)
    ).to.be.revertedWithCustomError(ctx.xfer, "AccessControlUnauthorizedAccount");
  });

  it("commit requires OwnerConfirmed state", async () => {
    const ctx = await setup();
    await walkTo(ctx, 4);
    await expect(
      ctx.xfer.connect(ctx.committing).commitTransfer(1, ethers.ZeroHash)
    ).to.be.revertedWithCustomError(ctx.xfer, "WrongState");
  });

  it("commit reverts if the same human signed step 3 (separation of duties)", async () => {
    const ctx = await setup();
    // Grant compliance officer ALSO the committing role to test the runtime guard.
    const COMMITTING = await ctx.xfer.COMMITTING_OFFICER_ROLE();
    await ctx.xfer.connect(ctx.admin).grantRole(COMMITTING, ctx.compliance.address);
    const { lockHash } = await walkTo(ctx, 5);
    await expect(
      ctx.xfer.connect(ctx.compliance).commitTransfer(1, lockHash)
    ).to.be.revertedWithCustomError(ctx.xfer, "SameOfficerForBothSteps");
  });

  it("commit reverts on lockHash mismatch", async () => {
    const ctx = await setup();
    await walkTo(ctx, 5);
    const wrong = ethers.keccak256(ethers.toUtf8Bytes("not the right hash"));
    await expect(
      ctx.xfer.connect(ctx.committing).commitTransfer(1, wrong)
    ).to.be.revertedWithCustomError(ctx.xfer, "LockHashMismatch");
  });

  it("commit succeeds end-to-end and moves the NFT", async () => {
    const ctx = await setup();
    const { lockHash } = await walkTo(ctx, 5);
    await expect(ctx.xfer.connect(ctx.committing).commitTransfer(1, lockHash))
      .to.emit(ctx.xfer, "TransferCommitted")
      .withArgs(1, 1, ctx.seller.address, ctx.buyer.address, ctx.committing.address);

    expect(await ctx.registry.ownerOf(1)).to.equal(ctx.buyer.address);
    const history = await ctx.registry.ownershipHistory(1);
    expect(history.length).to.equal(2);
    expect(history[1].owner).to.equal(ctx.buyer.address);
    expect(ethers.decodeBytes32String(history[1].reason)).to.equal("SALE");

    const t = await ctx.xfer.getTransfer(1);
    expect(t.status).to.equal(6); // Committed
  });

  it("commit reverts if seller no longer owns the token", async () => {
    const ctx = await setup();
    const { lockHash } = await walkTo(ctx, 5);

    // Yank the title out from under the transfer via admin path.
    const xferRole = await ctx.registry.TRANSFER_CONTRACT_ROLE();
    await ctx.registry.connect(ctx.admin).grantRole(xferRole, ctx.admin.address);
    await ctx.registry
      .connect(ctx.admin)
      .recordedTransfer(1, ctx.seller.address, ctx.stranger.address, ethers.encodeBytes32String("MANUAL"));

    await expect(
      ctx.xfer.connect(ctx.committing).commitTransfer(1, lockHash)
    ).to.be.revertedWithCustomError(ctx.xfer, "SellerNoLongerOwner");
  });

  // --------------------------------------------------- cancel

  it("seller can cancel before commit", async () => {
    const ctx = await setup();
    await walkTo(ctx, 1);
    await ctx.xfer.connect(ctx.seller).cancelTransfer(1, ethers.encodeBytes32String("CHANGED_MIND"));
    expect(await ctx.xfer.activeTransferOf(1)).to.equal(0);
    const t = await ctx.xfer.getTransfer(1);
    expect(t.status).to.equal(7); // Cancelled
  });

  it("buyer can cancel after they've approved", async () => {
    const ctx = await setup();
    await walkTo(ctx, 2);
    await ctx.xfer.connect(ctx.buyer).cancelTransfer(1, ethers.encodeBytes32String("BUYER_OUT"));
    const t = await ctx.xfer.getTransfer(1);
    expect(t.status).to.equal(7);
  });

  it("compliance officer can cancel even after kin quorum", async () => {
    const ctx = await setup();
    await walkTo(ctx, 4);
    await ctx.xfer.connect(ctx.compliance).cancelTransfer(1, ethers.encodeBytes32String("FRAUD_REPORT"));
    const t = await ctx.xfer.getTransfer(1);
    expect(t.status).to.equal(7);
  });

  it("strangers cannot cancel", async () => {
    const ctx = await setup();
    await walkTo(ctx, 2);
    await expect(
      ctx.xfer.connect(ctx.stranger).cancelTransfer(1, ethers.encodeBytes32String("X"))
    ).to.be.revertedWithCustomError(ctx.xfer, "NotAuthorisedToCancel");
  });

  it("cannot cancel an already-committed transfer", async () => {
    const ctx = await setup();
    const { lockHash } = await walkTo(ctx, 5);
    await ctx.xfer.connect(ctx.committing).commitTransfer(1, lockHash);
    await expect(
      ctx.xfer.connect(ctx.seller).cancelTransfer(1, ethers.encodeBytes32String("TOO_LATE"))
    ).to.be.revertedWithCustomError(ctx.xfer, "WrongState");
  });

  // --------------------------------------------------- views

  it("activeTransferOf clears after commit", async () => {
    const ctx = await setup();
    const { lockHash } = await walkTo(ctx, 5);
    expect(await ctx.xfer.activeTransferOf(1)).to.equal(1);
    await ctx.xfer.connect(ctx.committing).commitTransfer(1, lockHash);
    expect(await ctx.xfer.activeTransferOf(1)).to.equal(0);
  });

  it("getTransfer reverts for unknown id", async () => {
    const ctx = await setup();
    await expect(
      ctx.xfer.getTransfer(999)
    ).to.be.revertedWithCustomError(ctx.xfer, "UnknownTransfer");
  });
});
