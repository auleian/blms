import { Kin } from "../models/Kin.js";
import { User } from "../models/User.js";

const lower = (a) => String(a).toLowerCase();
const badRequest = (m) => Object.assign(new Error(m), { status: 400 });
const notFound   = (m) => Object.assign(new Error(m), { status: 404 });
const conflict   = (m) => Object.assign(new Error(m), { status: 409 });

function normaliseInput({ nin, fullName, phone, relationship, notes }) {
  const trim = (s) => (typeof s === "string" ? s.trim() : s);
  return {
    nin:          trim(nin),
    fullName:     trim(fullName),
    phone:        trim(phone),
    relationship: trim(relationship) || null,
    notes:        trim(notes) || null,
  };
}

export const KinService = {
  async listMine(ownerWallet) {
    return Kin.findAll({
      where: { ownerWallet: lower(ownerWallet) },
      order: [["created_at", "DESC"]],
    });
  },

  async listForOwner(ownerWallet) {
    return this.listMine(ownerWallet);
  },

  async getById({ ownerWallet, id }) {
    const row = await Kin.findByPk(id);
    if (!row || row.ownerWallet !== lower(ownerWallet)) throw notFound("Kin not found");
    return row;
  },

  async add({ ownerWallet, payload }) {
    const owner = lower(ownerWallet);
    const data = normaliseInput(payload ?? {});
    if (!data.nin)      throw badRequest("nin is required");
    if (!data.fullName) throw badRequest("fullName is required");
    if (!data.phone)    throw badRequest("phone is required");

    const me = await User.findOne({ where: { walletAddress: owner } });
    if (me?.nin && me.nin === data.nin) {
      throw badRequest("You cannot register yourself as your own kin");
    }

    const existing = await Kin.findOne({ where: { ownerWallet: owner, nin: data.nin } });
    if (existing) throw conflict("This person is already in your kin roster");

    return Kin.create({ ownerWallet: owner, ...data });
  },

  async remove({ ownerWallet, id }) {
    const row = await this.getById({ ownerWallet, id });
    await row.destroy();
    return { id };
  },
};
