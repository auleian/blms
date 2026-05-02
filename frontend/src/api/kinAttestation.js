import { api } from "./client.js";

export const kinAttestationApi = {
  open(transferId) {
    return api.post(`/api/kin-attestation/open/${transferId}`).then((r) => r.data);
  },
  status(transferId) {
    return api.get(`/api/kin-attestation/status/${transferId}`).then((r) => r.data);
  },
  list(transferId) {
    return api.get(`/api/kin-attestation/list/${transferId}`).then((r) => r.data);
  },
  vote({ transferId, kinNIN, otp, vote }) {
    return api.post("/api/kin-attestation/vote", { transferId, kinNIN, otp, vote }).then((r) => r.data);
  },
  tally(transferId) {
    return api.post(`/api/kin-attestation/tally/${transferId}`).then((r) => r.data);
  },
};
