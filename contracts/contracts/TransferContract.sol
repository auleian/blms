// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {ITitleRegistry} from "./interfaces/ITitleRegistry.sol";

/// @title  TransferContract — six-step funnel workflow for land sales.
///
/// @notice Each step rejects deals that won't pass before involving the next
///         set of people. The most expensive social step (kin quorum) only
///         runs for deals that already cleared buyer consent and government
///         compliance.
///
///                None
///                  │  initiateTransfer (seller)
///                  ▼
///              Initiated
///                  │  approveAsBuyer (buyer — verifies parcel matches deal)
///                  ▼
///           BuyerApproved
///                  │  markCompliancePassed (compliance officer — fees + constraints)
///                  ▼
///         CompliancePassed
///                  │  submitKinQuorum (kin relayer — off-chain SMS tally)
///                  ▼
///           KinQuorumMet
///                  │  confirmAsOwner (seller — emits TransferLocked(lockHash))
///                  ▼
///          OwnerConfirmed
///                  │  commitTransfer (committing officer — DIFFERENT human
///                  │                  from compliance officer; signature is
///                  │                  over lockHash; cannot modify any field)
///                  ▼
///             Committed
///
/// @dev    Anything fails at any step → Cancelled. No partial returns.
contract TransferContract is AccessControl {
    bytes32 public constant COMPLIANCE_OFFICER_ROLE = keccak256("COMPLIANCE_OFFICER_ROLE");
    bytes32 public constant COMMITTING_OFFICER_ROLE = keccak256("COMMITTING_OFFICER_ROLE");
    bytes32 public constant KIN_RELAYER_ROLE        = keccak256("KIN_RELAYER_ROLE");
    bytes32 private constant SALE_REASON            = bytes32("SALE");

    enum Status {
        None,
        Initiated,
        BuyerApproved,
        CompliancePassed,
        KinQuorumMet,
        OwnerConfirmed,
        Committed,
        Cancelled
    }

    struct Transfer {
        uint256 tokenId;
        address seller;
        address buyer;
        uint256 priceWei;

        // Per-step flags. Mirror the Status enum but kept as separate bools so
        // the off-chain mirror can render exact phase progress without enum maths.
        bool buyerApproved;
        bool compliancePassed;
        bool kinQuorumMet;
        bool ownerConfirmed;

        // Who signed step 3, so step 6 can enforce that a different human signs.
        address complianceOfficer;

        // Hash of the locked package, computed at step 5; the committing
        // officer's step-6 signature must include this exact hash, so they
        // cannot silently alter any field after step 5.
        bytes32 lockHash;

        // Off-chain kin attestation digest submitted by the kin relayer at
        // step 4. Treated as an opaque commitment here; the auditing layer
        // verifies it against per-kin SMS receipt hashes.
        bytes32 kinReceiptsRoot;

        Status  status;
        uint256 createdAt;
        uint256 committedAt;
    }

    ITitleRegistry public immutable registry;

    uint256 private _nextTransferId;
    mapping(uint256 => Transfer) private _transfers;
    mapping(uint256 => uint256)  private _activeTransferOfToken;

    // ----------------------------------------------------------------- events

    event TransferInitiated        (uint256 indexed transferId, uint256 indexed tokenId, address seller, address buyer, uint256 priceWei);
    event TransferBuyerApproved    (uint256 indexed transferId, address indexed buyer);
    event TransferComplianceMarked (uint256 indexed transferId, address indexed officer);
    event TransferKinQuorumMet     (uint256 indexed transferId, bytes32 receiptsRoot);
    /// One per kin who voted AGREED. Lets auditors verify any individual
    /// kin's vote out-of-band by re-hashing (transferId, NIN, vote, OTP).
    event KinReceiptLogged         (uint256 indexed transferId, bytes32 receiptHash);
    event TransferOwnerConfirmed   (uint256 indexed transferId);
    event TransferLocked           (uint256 indexed transferId, bytes32 lockHash);
    event TransferCommitted        (uint256 indexed transferId, uint256 indexed tokenId, address seller, address buyer, address committingOfficer);
    event TransferCancelled        (uint256 indexed transferId, address indexed canceller, bytes32 reason);

    // ----------------------------------------------------------------- errors

    error UnknownTransfer(uint256 transferId);
    error WrongState(Status expected, Status actual);
    error NotSeller();
    error NotBuyer();
    error AlreadyActive(uint256 tokenId, uint256 existingTransferId);
    error CannotSellToSelf();
    error SellerNoLongerOwner();
    error LockHashMismatch();
    error SameOfficerForBothSteps();
    error NotAuthorisedToCancel();

    // ------------------------------------------------------------ constructor

    constructor(address registryAddress, address admin) {
        registry = ITitleRegistry(registryAddress);
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        // Deliberately do NOT auto-grant the officer roles to admin — the
        // deploy/grant scripts must assign COMPLIANCE_OFFICER_ROLE and
        // COMMITTING_OFFICER_ROLE to *distinct* addresses for separation of
        // duties to mean anything.
    }

    // -------------------------------------------------------- step 1: initiate

    function initiateTransfer(uint256 tokenId, address buyer, uint256 priceWei)
        external
        returns (uint256 transferId)
    {
        if (registry.ownerOf(tokenId) != msg.sender) revert NotSeller();
        if (buyer == msg.sender) revert CannotSellToSelf();
        uint256 active = _activeTransferOfToken[tokenId];
        if (active != 0 && _isOpen(_transfers[active].status)) {
            revert AlreadyActive(tokenId, active);
        }

        transferId = ++_nextTransferId;
        Transfer storage t = _transfers[transferId];
        t.tokenId   = tokenId;
        t.seller    = msg.sender;
        t.buyer     = buyer;
        t.priceWei  = priceWei;
        t.status    = Status.Initiated;
        t.createdAt = block.timestamp;
        _activeTransferOfToken[tokenId] = transferId;

        emit TransferInitiated(transferId, tokenId, msg.sender, buyer, priceWei);
    }

    // -------------------------------------------------- step 2: buyer approves

    function approveAsBuyer(uint256 transferId) external {
        Transfer storage t = _mustBeAt(transferId, Status.Initiated);
        if (msg.sender != t.buyer) revert NotBuyer();
        t.buyerApproved = true;
        t.status = Status.BuyerApproved;
        emit TransferBuyerApproved(transferId, msg.sender);
    }

    // ----------------------------------------- step 3: compliance officer signs

    function markCompliancePassed(uint256 transferId)
        external
        onlyRole(COMPLIANCE_OFFICER_ROLE)
    {
        Transfer storage t = _mustBeAt(transferId, Status.BuyerApproved);
        t.compliancePassed     = true;
        t.complianceOfficer    = msg.sender;
        t.status               = Status.CompliancePassed;
        emit TransferComplianceMarked(transferId, msg.sender);
    }

    // ----------------------------------------- step 4: kin relayer submits quorum

    /// @notice Submit the off-chain kin quorum result.
    /// @param  transferId        the transfer being attested to.
    /// @param  receiptsRoot      keccak256-of-sorted-concatenation of perKinReceipts.
    /// @param  perKinReceipts    one hash per kin who voted AGREED. Each hash is
    ///                           keccak256(abi.encode(transferId, NIN, vote, OTP)).
    ///                           Anyone with a kin's claimed reply + OTP can verify.
    function submitKinQuorum(
        uint256 transferId,
        bytes32 receiptsRoot,
        bytes32[] calldata perKinReceipts
    )
        external
        onlyRole(KIN_RELAYER_ROLE)
    {
        Transfer storage t = _mustBeAt(transferId, Status.CompliancePassed);
        t.kinQuorumMet     = true;
        t.kinReceiptsRoot  = receiptsRoot;
        t.status           = Status.KinQuorumMet;

        for (uint256 i = 0; i < perKinReceipts.length; i++) {
            emit KinReceiptLogged(transferId, perKinReceipts[i]);
        }
        emit TransferKinQuorumMet(transferId, receiptsRoot);
    }

    // ----------------------------------- step 5: owner final-confirms; lock hash

    function confirmAsOwner(uint256 transferId) external {
        Transfer storage t = _mustBeAt(transferId, Status.KinQuorumMet);
        if (msg.sender != t.seller) revert NotSeller();

        t.ownerConfirmed = true;
        t.status         = Status.OwnerConfirmed;
        t.lockHash       = _computeLockHash(transferId, t);

        emit TransferOwnerConfirmed(transferId);
        emit TransferLocked(transferId, t.lockHash);
    }

    // ------------------------------------- step 6: committing officer commits

    /// @notice Committing officer co-signs the locked package and the title
    ///         moves on chain. The signature is over `expectedLockHash` —
    ///         any post-step-5 modification to fields would change the hash
    ///         and revert here. Officer must NOT be the same human who
    ///         signed step 3.
    function commitTransfer(uint256 transferId, bytes32 expectedLockHash)
        external
        onlyRole(COMMITTING_OFFICER_ROLE)
    {
        Transfer storage t = _mustBeAt(transferId, Status.OwnerConfirmed);
        if (msg.sender == t.complianceOfficer) revert SameOfficerForBothSteps();
        if (expectedLockHash != t.lockHash)    revert LockHashMismatch();
        if (registry.ownerOf(t.tokenId) != t.seller) revert SellerNoLongerOwner();

        t.status      = Status.Committed;
        t.committedAt = block.timestamp;
        _activeTransferOfToken[t.tokenId] = 0;

        registry.recordedTransfer(t.tokenId, t.seller, t.buyer, SALE_REASON);

        emit TransferCommitted(transferId, t.tokenId, t.seller, t.buyer, msg.sender);
    }

    // --------------------------------------------------------------- cancel

    /// @notice Either party, the assigned compliance officer, or any holder
    ///         of either officer role can cancel a not-yet-committed transfer.
    function cancelTransfer(uint256 transferId, bytes32 reason) external {
        Transfer storage t = _transfers[transferId];
        if (t.status == Status.None) revert UnknownTransfer(transferId);
        if (!_isOpen(t.status))      revert WrongState(Status.Initiated, t.status);

        bool authorised =
            msg.sender == t.seller ||
            msg.sender == t.buyer ||
            msg.sender == t.complianceOfficer ||
            hasRole(COMPLIANCE_OFFICER_ROLE, msg.sender) ||
            hasRole(COMMITTING_OFFICER_ROLE, msg.sender);
        if (!authorised) revert NotAuthorisedToCancel();

        t.status = Status.Cancelled;
        _activeTransferOfToken[t.tokenId] = 0;
        emit TransferCancelled(transferId, msg.sender, reason);
    }

    // ----------------------------------------------------------------- views

    function getTransfer(uint256 transferId) external view returns (Transfer memory) {
        Transfer memory t = _transfers[transferId];
        if (t.status == Status.None) revert UnknownTransfer(transferId);
        return t;
    }

    function activeTransferOf(uint256 tokenId) external view returns (uint256) {
        uint256 id = _activeTransferOfToken[tokenId];
        if (id == 0 || !_isOpen(_transfers[id].status)) return 0;
        return id;
    }

    function totalTransfers() external view returns (uint256) { return _nextTransferId; }

    /// @notice Recompute the hash that the committing officer must pass at
    ///         step 6. Useful for the frontend to display the lockHash to
    ///         the user before they sign step 5.
    function previewLockHash(uint256 transferId) external view returns (bytes32) {
        Transfer memory t = _transfers[transferId];
        if (t.status == Status.None) revert UnknownTransfer(transferId);
        return _computeLockHash(transferId, t);
    }

    // -------------------------------------------------------------- internals

    function _isOpen(Status s) internal pure returns (bool) {
        return s != Status.None && s != Status.Committed && s != Status.Cancelled;
    }

    function _mustBeAt(uint256 transferId, Status expected)
        internal
        view
        returns (Transfer storage t)
    {
        t = _transfers[transferId];
        if (t.status == Status.None)   revert UnknownTransfer(transferId);
        if (t.status != expected)      revert WrongState(expected, t.status);
    }

    function _computeLockHash(uint256 transferId, Transfer memory t)
        internal
        pure
        returns (bytes32)
    {
        return keccak256(abi.encode(
            transferId,
            t.tokenId,
            t.seller,
            t.buyer,
            t.priceWei,
            t.kinReceiptsRoot
        ));
    }
}
