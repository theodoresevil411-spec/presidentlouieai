import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useApp } from './context/AppContext';
import { AppShell } from './components/AppShell';
import { AuthPage } from './pages/AuthPage';
import { HomePage } from './pages/HomePage';
import { LearnPage } from './pages/LearnPage';
import { PacksPage } from './pages/PacksPage';
import { PackDetailPage } from './pages/PackDetailPage';
import { ScalingLabPage } from './pages/ScalingLabPage';
import { LessonPage } from './pages/LessonPage';
import { TeachMapPage } from './pages/TeachMapPage';
import { WhiteboardPage } from './pages/WhiteboardPage';
import { DebateAnalyzerPage } from './pages/DebateAnalyzerPage';
import { ResponseGeneratorPage } from './pages/ResponseGeneratorPage';
import { LiveDebatePage } from './pages/LiveDebatePage';
import { PracticeArenaPage } from './pages/PracticeArenaPage';
import { KnowledgeLibraryPage } from './pages/KnowledgeLibraryPage';
import { MyArgumentsPage } from './pages/MyArgumentsPage';
import { DebateHistoryPage } from './pages/DebateHistoryPage';
import { AchievementsPage } from './pages/AchievementsPage';
import { ProfilePage } from './pages/ProfilePage';
import { SettingsPage } from './pages/SettingsPage';
import { OwnerPanel } from './pages/OwnerPanel';
import { DeveloperMode } from './pages/DeveloperMode';
import { FloatingAssistant } from './pages/FloatingAssistant';
import { SkillLevelPage } from './pages/SkillLevelPage';
import { SkillQuizPage } from './pages/SkillQuizPage';
import { DebateTimerPage } from './pages/DebateTimerPage';
import { RapidFirePage } from './pages/RapidFirePage';
import { ReviewPage } from './pages/ReviewPage';
import { Spinner } from './components/UI';
import { EagleEmblem } from './components/Logo';
import { ShieldAlert } from 'lucide-react';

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
