import { api } from "./client.js";

export const transfersApi = {
  recordInitiated(payload) {
    return api.post("/api/transfers", payload).then((r) => r.data);
  },
  sync(id, txHash, step) {
    return api.patch(`/api/transfers/${id}/sync`, { txHash, step }).then((r) => r.data);
  },
  listMine() {
    return api.get("/api/transfers/mine").then((r) => r.data);
  },
  listPendingBuyer() {
    return api.get("/api/transfers/pending-buyer").then((r) => r.data);
  },
  listPendingOwnerConfirm() {
    return api.get("/api/transfers/pending-owner-confirm").then((r) => r.data);
  },
  listPendingCompliance() {
    return api.get("/api/transfers/pending-compliance").then((r) => r.data);
  },
  listPendingCommit() {
    return api.get("/api/transfers/pending-commit").then((r) => r.data);
  },
  get(id) {
    return api.get(`/api/transfers/${id}`).then((r) => r.data);
  },
};
