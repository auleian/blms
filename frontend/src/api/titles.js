import { api } from "./client.js";

export const titlesApi = {
  create(formData) {
    return api.post("/api/titles", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    }).then((r) => r.data);
  },
  listMine() {
    return api.get("/api/titles/mine").then((r) => r.data);
  },
  listPending() {
    return api.get("/api/titles/pending").then((r) => r.data);
  },
  get(id) {
    return api.get(`/api/titles/${id}`).then((r) => r.data);
  },
  // Fetches an attachment as a Blob through the authenticated client (the
  // download route is JWT-gated, so a bare <a href> can't reach it).
  openDocument(id, docType) {
    return api
      .get(`/api/titles/${id}/documents/${docType}`, { responseType: "blob" })
      .then((r) => r.data);
  },
  recordMint(id, payload) {
    return api.patch(`/api/titles/${id}/minted`, payload).then((r) => r.data);
  },
  reject(id, reason) {
    return api.patch(`/api/titles/${id}/reject`, { reason }).then((r) => r.data);
  },
};
