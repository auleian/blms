import { api } from "./client.js";

export const kinApi = {
  listMine() {
    return api.get("/api/kin").then((r) => r.data);
  },
  add(payload) {
    return api.post("/api/kin", payload).then((r) => r.data);
  },
  remove(id) {
    return api.delete(`/api/kin/${id}`).then((r) => r.data);
  },
  get(id) {
    return api.get(`/api/kin/${id}`).then((r) => r.data);
  },
};
