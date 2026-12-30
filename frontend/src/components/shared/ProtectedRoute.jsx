import { Navigate } from 'react-router-dom';
import { usePortal } from '../../context/AuthContext';
import { matchesUser } from '../../context/session';

function PortalRoute({ children, role, signIn }) {
  const { loading, session } = usePortal(role);
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="spinner" aria-label="Loading DocNest" />
      </div>
    );
  }
  if (!matchesUser(session?.profile, session?.user)) return <Navigate to={signIn} replace />;
  return children;
}

export function PatientProtectedRoute({ children }) {
  return <PortalRoute role="patient" signIn="/login">{children}</PortalRoute>;
}

export function HospitalProtectedRoute({ children }) {
  return <PortalRoute role="hospital" signIn="/hospital/login">{children}</PortalRoute>;
}
