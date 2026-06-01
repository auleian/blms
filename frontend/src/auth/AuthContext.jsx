import { createContext, useContext, useEffect, useMemo, useState, useCallback } from "react";
import { BrowserProvider } from "ethers";
import { api } from "../api/client.js";

const AuthContext = createContext(null);

const TOKEN_KEY = "blms.token";
const USER_KEY  = "blms.user";

function loadStoredUser() {
  try {
    const u = localStorage.getItem(USER_KEY);
    return u ? JSON.parse(u) : null;
  } catch { return null; }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(loadStoredUser);
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState(null);

  const persist = useCallback((nextToken, nextUser) => {
    if (nextToken) localStorage.setItem(TOKEN_KEY, nextToken);
    else localStorage.removeItem(TOKEN_KEY);
    if (nextUser) localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
    else localStorage.removeItem(USER_KEY);
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const signIn = useCallback(async () => {
    setError(null);
    if (!window.ethereum) {
      setError("MetaMask not detected. Install the extension to sign in.");
      return;
    }
    setIsConnecting(true);
    try {
      const provider = new BrowserProvider(window.ethereum);
      const accounts = await provider.send("eth_requestAccounts", []);
      const walletAddress = accounts[0];

      // Make sure we're on the chain the contracts are deployed to.
      const expectedChainId = Number(import.meta.env.VITE_CHAIN_ID ?? 31337);
      const network = await provider.getNetwork();
      if (Number(network.chainId) !== expectedChainId) {
        const hexChainId = `0x${expectedChainId.toString(16)}`;
        try {
          await window.ethereum.request({
            method: "wallet_switchEthereumChain",
            params: [{ chainId: hexChainId }],
          });
        } catch (switchErr) {
          // 4902 = chain not added in MetaMask.
          if (switchErr?.code === 4902 && expectedChainId === 31337) {
            await window.ethereum.request({
              method: "wallet_addEthereumChain",
              params: [{
                chainId: hexChainId,
                chainName: "Hardhat (BLMS dev)",
                rpcUrls: ["http://127.0.0.1:8545"],
                nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
              }],
            });
          } else {
            throw new Error(`Switch MetaMask to chain ${expectedChainId} and try again.`);
          }
        }
      }

      const signer = await provider.getSigner();

      const { data: nonceRes } = await api.post("/api/auth/nonce", { walletAddress });
      const signature = await signer.signMessage(nonceRes.message);

      const { data: verifyRes } = await api.post("/api/auth/verify", { walletAddress, signature });
      persist(verifyRes.token, verifyRes.user);
    } catch (err) {
      const msg = err?.response?.data?.error ?? err?.message ?? "Sign-in failed";
      setError(msg);
    } finally {
      setIsConnecting(false);
    }
  }, [persist]);

  const signOut = useCallback(() => persist(null, null), [persist]);

  // Replace the cached user (e.g. after a profile update) without re-signing in.
  const updateUser = useCallback((nextUser) => {
    localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
    setUser(nextUser);
  }, []);

  useEffect(() => {
    if (!window.ethereum) return;
    const onAccountsChanged = (accounts) => {
      if (!accounts || accounts.length === 0) signOut();
      else if (user && accounts[0].toLowerCase() !== user.walletAddress) signOut();
    };
    window.ethereum.on?.("accountsChanged", onAccountsChanged);
    return () => window.ethereum.removeListener?.("accountsChanged", onAccountsChanged);
  }, [user, signOut]);

  const value = useMemo(
    () => ({ user, token, isAuthenticated: !!token, isConnecting, error, signIn, signOut, updateUser }),
    [user, token, isConnecting, error, signIn, signOut, updateUser]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
