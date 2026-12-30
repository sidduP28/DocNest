import axios from 'axios';
import { usePortal } from './AuthContext';
import { API } from './session';

export function usePatientAuth() {
  const portal = usePortal('patient');

  async function updatePatient(id, updates) {
    const token = await portal.getToken();
    const res = await axios.patch(API + '/api/patient/profile/' + id, updates, {
      headers: { Authorization: 'Bearer ' + token },
    });
    portal.updateProfile('patient', res.data);
    return res.data;
  }

  return {
    ...portal, patient: portal.session?.profile, updatePatient,
    finishRegistration: (user, profile) => portal.accept('patient', user, profile),
  };
}
