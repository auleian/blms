import { User } from "../models/User.js";
import { publicUser } from "./userView.js";
import { sha256OfFile } from "../middleware/upload.js";

const lower = (a) => String(a).toLowerCase();
const notFound = (m) => Object.assign(new Error(m), { status: 404 });

// Editable profile fields (wallet + role are not user-editable).
const EDITABLE = ["firstName", "lastName", "email", "phone", "nin", "poBox"];

export const ProfileService = {
  /** Update the signed-in user's profile + optional National ID scan. */
  async update({ walletAddress, body, file }) {
    const user = await User.findOne({ where: { walletAddress: lower(walletAddress) } });
    if (!user) throw notFound("User not found");

    for (const field of EDITABLE) {
      if (body?.[field] !== undefined) {
        const v = String(body[field]).trim();
        user[field] = v === "" ? null : v;
      }
    }

    if (file) {
      user.nationalIdCid = `local:${sha256OfFile(file.path)}`;
      user.nationalIdFilename = file.originalname;
      user.nationalIdLocalPath = file.path;
      user.nationalIdMimeType = file.mimetype;
      user.nationalIdSizeBytes = file.size;
    }

    await user.save();
    return publicUser(user);
  },

  /** Resolve a user's National ID file for streaming (caller must authorise). */
  async getNationalId(walletAddress) {
    const user = await User.findOne({ where: { walletAddress: lower(walletAddress) } });
    if (!user || !user.nationalIdLocalPath) throw notFound("No National ID on file");
    return user;
  },
};
