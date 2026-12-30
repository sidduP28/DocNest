import { usePortal } from './AuthContext';

export function useHospitalAuth() {
  const portal = usePortal('hospital');
  return {
    ...portal, hospital: portal.session?.profile,
    setHospital: profile => portal.updateProfile('hospital', profile),
  };
}
