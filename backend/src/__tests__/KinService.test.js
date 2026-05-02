import { resetDb } from "./setup.js";
import { User } from "../models/User.js";
import { Kin } from "../models/Kin.js";
import { KinService } from "../services/KinService.js";

const W1 = "0x1111111111111111111111111111111111111111";
const W2 = "0x2222222222222222222222222222222222222222";

const samplePayload = {
  nin: "CM12345678ABCD",
  fullName: "Nambi Brian Okello",
  phone: "+256770111222",
  relationship: "Brother",
};

beforeEach(async () => {
  await resetDb();
  await User.bulkCreate([
    { walletAddress: W1, role: "LAND_OWNER", nin: "CM00000000OWNR" },
    { walletAddress: W2, role: "LAND_OWNER" },
  ]);
});

test("add stores a kin under the owner wallet", async () => {
  const row = await KinService.add({ ownerWallet: W1, payload: samplePayload });
  expect(row.ownerWallet).toBe(W1);
  expect(row.nin).toBe(samplePayload.nin);
  expect(row.fullName).toBe(samplePayload.fullName);
});

test("listMine returns only the auth wallet's kin", async () => {
  await KinService.add({ ownerWallet: W1, payload: samplePayload });
  await KinService.add({ ownerWallet: W2, payload: { ...samplePayload, nin: "CM99999999OTHR" } });
  const mine = await KinService.listMine(W1);
  expect(mine).toHaveLength(1);
  expect(mine[0].ownerWallet).toBe(W1);
});

test("add rejects duplicate NIN under the same owner", async () => {
  await KinService.add({ ownerWallet: W1, payload: samplePayload });
  await expect(
    KinService.add({ ownerWallet: W1, payload: samplePayload })
  ).rejects.toMatchObject({ status: 409 });
});

test("add rejects the owner registering themselves as kin", async () => {
  await expect(
    KinService.add({ ownerWallet: W1, payload: { ...samplePayload, nin: "CM00000000OWNR" } })
  ).rejects.toMatchObject({ status: 400 });
});

test("add rejects missing required fields", async () => {
  await expect(
    KinService.add({ ownerWallet: W1, payload: { fullName: "x", phone: "y" } })
  ).rejects.toMatchObject({ status: 400 });
});

test("remove deletes only the caller's kin", async () => {
  const mine = await KinService.add({ ownerWallet: W1, payload: samplePayload });
  await KinService.remove({ ownerWallet: W1, id: mine.id });
  expect(await Kin.count()).toBe(0);
});

test("remove refuses cross-owner deletion", async () => {
  const w1Kin = await KinService.add({ ownerWallet: W1, payload: samplePayload });
  await expect(
    KinService.remove({ ownerWallet: W2, id: w1Kin.id })
  ).rejects.toMatchObject({ status: 404 });
  expect(await Kin.count()).toBe(1);
});
