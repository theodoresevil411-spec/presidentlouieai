import { lazy, Suspense } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useApp } from './context/AppContext';
import { AppShell } from './components/AppShell';
import { AuthPage } from './pages/AuthPage';
import { HomePage } from './pages/HomePage';
import { FloatingAssistant } from './pages/FloatingAssistant';
import { SkillLevelPage } from './pages/SkillLevelPage';
import { Spinner } from './components/UI';
import { EagleEmblem } from './components/Logo';
import { ShieldAlert } from 'lucide-react';

// Secondary pages load on demand so the first screen (sign-in or Home) stays light.
const LearnPage = lazy(() => import('./pages/LearnPage').then((m) => ({ default: m.LearnPage })));
const PacksPage = lazy(() => import('./pages/PacksPage').then((m) => ({ default: m.PacksPage })));
const PackDetailPage = lazy(() => import('./pages/PackDetailPage').then((m) => ({ default: m.PackDetailPage })));
const ScalingLabPage = lazy(() => import('./pages/ScalingLabPage').then((m) => ({ default: m.ScalingLabPage })));
const LessonPage = lazy(() => import('./pages/LessonPage').then((m) => ({ default: m.LessonPage })));
const TeachMapPage = lazy(() => import('./pages/TeachMapPage').then((m) => ({ default: m.TeachMapPage })));
const WhiteboardPage = lazy(() => import('./pages/WhiteboardPage').then((m) => ({ default: m.WhiteboardPage })));
const DebateAnalyzerPage = lazy(() => import('./pages/DebateAnalyzerPage').then((m) => ({ default: m.DebateAnalyzerPage })));
const ResponseGeneratorPage = lazy(() => import('./pages/ResponseGeneratorPage').then((m) => ({ default: m.ResponseGeneratorPage })));
const LiveDebatePage = lazy(() => import('./pages/LiveDebatePage').then((m) => ({ default: m.LiveDebatePage })));
const PracticeArenaPage = lazy(() => import('./pages/PracticeArenaPage').then((m) => ({ default: m.PracticeArenaPage })));
const KnowledgeLibraryPage = lazy(() => import('./pages/KnowledgeLibraryPage').then((m) => ({ default: m.KnowledgeLibraryPage })));
const MyArgumentsPage = lazy(() => import('./pages/MyArgumentsPage').then((m) => ({ default: m.MyArgumentsPage })));
const DebateHistoryPage = lazy(() => import('./pages/DebateHistoryPage').then((m) => ({ default: m.DebateHistoryPage })));
const AchievementsPage = lazy(() => import('./pages/AchievementsPage').then((m) => ({ default: m.AchievementsPage })));
const ProfilePage = lazy(() => import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const OwnerPanel = lazy(() => import('./pages/OwnerPanel').then((m) => ({ default: m.OwnerPanel })));
const DeveloperMode = lazy(() => import('./pages/DeveloperMode').then((m) => ({ default: m.DeveloperMode })));
const SkillQuizPage = lazy(() => import('./pages/SkillQuizPage').then((m) => ({ default: m.SkillQuizPage })));
const DebateTimerPage = lazy(() => import('./pages/DebateTimerPage').then((m) => ({ default: m.DebateTimerPage })));
const RapidFirePage = lazy(() => import('./pages/RapidFirePage').then((m) => ({ default: m.RapidFirePage })));
const ReviewPage = lazy(() => import('./pages/ReviewPage').then((m) => ({ default: m.ReviewPage })));
const Big100Page = lazy(() => import('./pages/Big100Page').then((m) => ({ default: m.Big100Page })));
const LogicLabPage = lazy(() => import('./pages/LogicLabPage').then((m) => ({ default: m.LogicLabPage })));
const LegalPage = lazy(() => import('./pages/LegalPage').then((m) => ({ default: m.LegalPage })));

function LoadingScreen() {
  return <div className="boot-screen"><EagleEmblem size={80} /><div className="boot-title">PRESIDENT LOUIE AI</div><Spinner size={24} /><div className="muted">Preparing the command center…</div></div>;
}

function Protected() {
  const { user, settings, loading } = useApp();
  const location = useLocation();
  if (loading) return <LoadingScreen />;
  if (!user) return <AuthPage />;
  if (settings && !settings.skillChosen && location.pathname !== '/welcome') return <Navigate to="/welcome" replace />;
  return <Outlet />;
}

function OwnerOnly({ children }: { children: React.ReactNode }) {
  const { user, settings } = useApp();
  if (user?.role !== 'owner') return <div className="page-content"><div className="card denied-card"><ShieldAlert size={40} /><h2>Owner authorization required</h2><p className="muted">This area is reserved for the authenticated owner account. The server verifies this permission on every request.</p></div></div>;
  if (settings?.mode !== 'owner') return <Navigate to="/owner" replace />;
  return <>{children}</>;
}

function DeveloperOnly({ children }: { children: React.ReactNode }) {
  const { user, settings } = useApp();
  if (user?.role !== 'owner') return <div className="page-content"><div className="card denied-card"><ShieldAlert size={40} /><h2>Developer authorization required</h2><p className="muted">Developer Mode is reserved for the authenticated owner account.</p></div></div>;
  if (settings?.mode !== 'developer') return <Navigate to="/developer" replace />;
  return <>{children}</>;
}

function NotFound() {
  return <div className="page-content"><div className="card denied-card"><EagleEmblem size={60} /><h2>This corridor does not exist</h2><p className="muted">Use the navigation to return to the academy.</p><a className="btn btn-primary" href="/home">Return Home</a></div></div>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/floating" element={<FloatingAssistant />} />
      <Route path="/privacy" element={<Suspense fallback={null}><LegalPage kind="privacy" /></Suspense>} />
      <Route path="/terms" element={<Suspense fallback={null}><LegalPage kind="terms" /></Suspense>} />
      <Route element={<Protected />}>
        <Route path="/welcome" element={<SkillLevelPage />} />
        <Route element={<AppShell />}>
          <Route index element={<Navigate to="/home" replace />} />
          <Route path="/home" element={<HomePage />} />
          <Route path="/learn" element={<LearnPage />} />
          <Route path="/learn/:id" element={<LessonPage />} />
          <Route path="/packs" element={<PacksPage />} />
          <Route path="/packs/:id" element={<PackDetailPage />} />
          <Route path="/powerscaling" element={<ScalingLabPage />} />
          <Route path="/teachmap" element={<TeachMapPage />} />
          <Route path="/whiteboard" element={<WhiteboardPage />} />
          <Route path="/skill-quiz" element={<SkillQuizPage />} />
          <Route path="/timer" element={<DebateTimerPage />} />
          <Route path="/rapid-fire" element={<RapidFirePage />} />
          <Route path="/review" element={<ReviewPage />} />
          <Route path="/big100" element={<Big100Page />} />
          <Route path="/logic-lab" element={<LogicLabPage />} />
          <Route path="/analyzer" element={<DebateAnalyzerPage />} />
          <Route path="/generator" element={<ResponseGeneratorPage />} />
          <Route path="/live" element={<LiveDebatePage />} />
          <Route path="/practice" element={<PracticeArenaPage />} />
          <Route path="/library" element={<KnowledgeLibraryPage />} />
          <Route path="/arguments" element={<MyArgumentsPage />} />
          <Route path="/history" element={<DebateHistoryPage />} />
          <Route path="/achievements" element={<AchievementsPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/owner" element={<OwnerOnly><OwnerPanel /></OwnerOnly>} />
          <Route path="/developer" element={<DeveloperOnly><DeveloperMode /></DeveloperOnly>} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Route>
    </Routes>
  );
}
