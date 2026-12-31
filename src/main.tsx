import React, { lazy } from "react";
import ReactDOM from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import App from "./App";
import AuthGate from "./components/AuthGate";
import ErrorBoundary from "./components/ErrorBoundary";
import { initSentry } from "./lib/sentry";
// Fonts are bundled and served from our own domain, not Google Fonts, so a
// slow third-party server can't hold up the first paint.
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/ibm-plex-mono/600.css";
import "./App.css";

initSentry();

// Pages are code-split so the initial boot only loads what the first route needs.
const Queue = lazy(() => import("./pages/Queue"));
const Watchlist = lazy(() => import("./pages/Watchlist"));
const ReleaseRadar = lazy(() => import("./pages/ReleaseRadar"));
const Packet = lazy(() => import("./pages/Packet"));
const AnswerVault = lazy(() => import("./pages/AnswerVault"));
const ResumeLab = lazy(() => import("./pages/ResumeLab"));
const FocusSession = lazy(() => import("./pages/FocusSession"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Applications = lazy(() => import("./pages/Applications"));
const Internships = lazy(() => import("./pages/Internships"));
const ResumeCenter = lazy(() => import("./pages/ResumeCenter"));
const Toolkit = lazy(() => import("./pages/Toolkit"));
const Bullets = lazy(() => import("./pages/Bullets"));
const Networking = lazy(() => import("./pages/Networking"));
const InterviewPrep = lazy(() => import("./pages/InterviewPrep"));
const OALab = lazy(() => import("./pages/OALab"));
const DiagnosticsPage = lazy(() => import("./pages/Diagnostics"));
const ProgressReport = lazy(() => import("./pages/ProgressReport"));
const PrepEngine = lazy(() => import("./pages/PrepEngine"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Experiences = lazy(() => import("./pages/Experiences"));
const ApplyAssist = lazy(() => import("./pages/ApplyAssist"));
const Emails = lazy(() => import("./pages/Emails"));
const Profile = lazy(() => import("./pages/Profile"));
const AIChat = lazy(() => import("./pages/AIChat"));
const Settings = lazy(() => import("./pages/Settings"));

const router = createBrowserRouter([
  {
    path: "/",
    element: <App />,
    children: [
      { index: true, element: <Queue /> },
      { path: "dashboard", element: <Dashboard /> },
      { path: "applications", element: <Applications /> },
      { path: "internships", element: <Internships /> },
      { path: "watchlist", element: <Watchlist /> },
      { path: "radar", element: <ReleaseRadar /> },
      { path: "packet", element: <Packet /> },
      { path: "answers", element: <AnswerVault /> },
      { path: "resume-lab", element: <ResumeLab /> },
      { path: "focus", element: <FocusSession /> },
      { path: "resumes", element: <ResumeCenter /> },
      { path: "toolkit", element: <Toolkit /> },
      { path: "toolkit/bullets", element: <Toolkit /> },
      { path: "toolkit/experiences", element: <Toolkit /> },
      { path: "toolkit/answers", element: <Toolkit /> },
      { path: "bullets", element: <Bullets /> },
      { path: "networking", element: <Networking /> },
      { path: "prep", element: <InterviewPrep /> },
      { path: "oa", element: <OALab /> },
      { path: "diagnostics", element: <DiagnosticsPage /> },
      { path: "report", element: <ProgressReport /> },
      { path: "prep-engine", element: <PrepEngine /> },
      { path: "experiences", element: <Experiences /> },
      { path: "apply", element: <ApplyAssist /> },
      { path: "emails", element: <Emails /> },
      { path: "profile", element: <Profile /> },
      { path: "chat", element: <AIChat /> },
      { path: "settings", element: <Settings /> },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <ErrorBoundary level="app">
      <AuthGate>
        <RouterProvider router={router} />
      </AuthGate>
    </ErrorBoundary>
  </React.StrictMode>,
);
