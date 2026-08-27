import { Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/ProtectedRoute';
import { LoginPage } from './pages/LoginPage';
import { SignupPage } from './pages/SignupPage';
import { DashboardPage } from './pages/DashboardPage';
import { AdminPage } from './pages/AdminPage';
import { UnauthorizedPage } from './pages/UnauthorizedPage';
import { WaveformDevPage } from './pages/dev/WaveformDevPage';
import { SessionSocketDevPage } from './pages/dev/SessionSocketDevPage';
import { LiveSessionPage } from './pages/LiveSessionPage';
import { PatientDetailPage } from './pages/PatientDetailPage';
import { SessionReviewPage } from './pages/SessionReviewPage';
import { Role } from './types/auth';

function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/unauthorized" element={<UnauthorizedPage />} />
      <Route path="/dev/waveform" element={<WaveformDevPage />} />

      <Route element={<ProtectedRoute />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/dev/session-socket" element={<SessionSocketDevPage />} />
        <Route path="/sessions/:sessionId/live" element={<LiveSessionPage />} />
        <Route path="/sessions/:sessionId" element={<SessionReviewPage />} />
        <Route path="/patients/:patientId" element={<PatientDetailPage />} />
      </Route>

      <Route element={<ProtectedRoute roles={[Role.ADMIN]} />}>
        <Route path="/admin" element={<AdminPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
