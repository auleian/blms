import { useEffect } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { Container, Button, Alert } from "../components/ui.jsx";

export default function Login() {
  const { signIn, isAuthenticated, isConnecting, error } = useAuth();
  const location = useLocation();
  const from = location.state?.from ?? "/dashboard";

  useEffect(() => {
    document.title = "Sign in · BLMS";
  }, []);

  if (isAuthenticated) return <Navigate to={from} replace />;

  const hasMetaMask = typeof window !== "undefined" && Boolean(window.ethereum);

  return (
    <Container size="sm" className="py-12 md:py-16">
      <h1 className="font-headline text-4xl md:text-5xl font-extrabold tracking-tight mb-3">
        Sign in
      </h1>
      <p className="text-slate-600 leading-relaxed mb-6">
        Sign a one-time message with MetaMask to prove control of your wallet.
        Signing is free, no transaction is sent.
      </p>

      {!hasMetaMask && (
        <div className="mb-4">
          <Alert severity="warning">
            MetaMask not detected. Install the browser extension from{" "}
            <a
              href="https://metamask.io"
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-uganda-red underline underline-offset-2"
            >
              metamask.io
            </a>{" "}
            to continue.
          </Alert>
        </div>
      )}

      {error && <div className="mb-4"><Alert severity="error">{error}</Alert></div>}

      <div className="flex flex-col gap-3">
        <Button
          size="lg"
          disabled={!hasMetaMask || isConnecting}
          onClick={signIn}
        >
          {isConnecting ? "Waiting for signature…" : "Connect MetaMask & sign in"}
        </Button>
        <p className="text-sm text-slate-600 leading-relaxed">
          New here? Connecting will create your account automatically.
          Default role is <strong className="font-bold">Land owner</strong>; government-official
          access is granted manually.
        </p>
      </div>
    </Container>
  );
}
