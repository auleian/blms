import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "./auth/AuthContext.jsx";
import NavBar from "./components/NavBar.jsx";
import RequireAuth from "./components/RequireAuth.jsx";

// Code-split routes so the initial bundle is small and parallelised.
const Landing           = lazy(() => import("./pages/Landing.jsx"));
const Verify            = lazy(() => import("./pages/Verify.jsx"));
const Search            = lazy(() => import("./pages/Search.jsx"));
const Login             = lazy(() => import("./pages/Login.jsx"));
const Dashboard         = lazy(() => import("./pages/Dashboard.jsx"));
const CreateTitle       = lazy(() => import("./pages/CreateTitle.jsx"));
const MyTitles          = lazy(() => import("./pages/MyTitles.jsx"));
const PendingApprovals  = lazy(() => import("./pages/PendingApprovals.jsx"));
const InitiateTransfer    = lazy(() => import("./pages/InitiateTransfer.jsx"));
const MyTransfers         = lazy(() => import("./pages/MyTransfers.jsx"));
const PendingCompliance   = lazy(() => import("./pages/PendingCompliance.jsx"));
const PendingCommit       = lazy(() => import("./pages/PendingCommit.jsx"));
const MyKin               = lazy(() => import("./pages/MyKin.jsx"));
const InitiateSubdivision = lazy(() => import("./pages/InitiateSubdivision.jsx"));
const MySubdivisions      = lazy(() => import("./pages/MySubdivisions.jsx"));
const PendingSubdivisions = lazy(() => import("./pages/PendingSubdivisions.jsx"));

function RouteFallback() {
  return (
    <div className="h-1 w-full overflow-hidden bg-slate-200">
      <div className="h-full w-1/3 bg-uganda-yellow animate-[loadingBar_1.2s_ease-in-out_infinite]" />
      <style>{`@keyframes loadingBar { 0% { transform: translateX(-100%); } 100% { transform: translateX(400%); } }`}</style>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <NavBar />
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/verify" element={<Verify />} />
            <Route path="/search" element={<Search />} />
            <Route path="/login" element={<Login />} />
            <Route path="/dashboard" element={<RequireAuth><Dashboard /></RequireAuth>} />
            <Route path="/dashboard/create-title"
              element={<RequireAuth roles={["LAND_OWNER", "GOV_OFFICIAL"]}><CreateTitle /></RequireAuth>} />
            <Route path="/dashboard/my-titles"
              element={<RequireAuth><MyTitles /></RequireAuth>} />
            <Route path="/dashboard/pending-approvals"
              element={<RequireAuth roles={["GOV_OFFICIAL"]}><PendingApprovals /></RequireAuth>} />
            <Route path="/dashboard/transfers"
              element={<RequireAuth><MyTransfers /></RequireAuth>} />
            <Route path="/dashboard/transfers/new"
              element={<RequireAuth><InitiateTransfer /></RequireAuth>} />
            <Route path="/dashboard/pending-compliance"
              element={<RequireAuth roles={["GOV_OFFICIAL"]}><PendingCompliance /></RequireAuth>} />
            <Route path="/dashboard/pending-commit"
              element={<RequireAuth roles={["GOV_OFFICIAL"]}><PendingCommit /></RequireAuth>} />
            <Route path="/dashboard/kin"
              element={<RequireAuth roles={["LAND_OWNER"]}><MyKin /></RequireAuth>} />
            <Route path="/dashboard/subdivisions"
              element={<RequireAuth><MySubdivisions /></RequireAuth>} />
            <Route path="/dashboard/subdivisions/new"
              element={<RequireAuth><InitiateSubdivision /></RequireAuth>} />
            <Route path="/dashboard/pending-subdivisions"
              element={<RequireAuth roles={["GOV_OFFICIAL"]}><PendingSubdivisions /></RequireAuth>} />
            <Route path="*" element={<Landing />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
}
