import { api } from "./client.js";

export const profileApi = {
  // Update profile + optional National ID file (multipart).
  update(formData) {
    return api
      .patch("/api/profile", formData, { headers: { "Content-Type": "multipart/form-data" } })
      .then((r) => r.data);
  },
  // Fetch a National ID scan as a Blob through the authenticated client.
  openNationalId(wallet) {
    return api
      .get(`/api/profile/${wallet}/national-id`, { responseType: "blob" })
      .then((r) => r.data);
  },
};
