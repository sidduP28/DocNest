import axios from 'axios';

export const API = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '');
const KEY = 'docnest.session';

export function rememberSession(role, uid) {
  sessionStorage.setItem(KEY, JSON.stringify({ role, uid }));
}

export function forgetSession() {
  sessionStorage.removeItem(KEY);
  sessionStorage.removeItem('docnest_hospital_session');
}

export function savedRole(uid) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY));
    if (uid && saved?.uid === uid && ['patient', 'hospital'].includes(saved.role)) return saved.role;
  } catch {
    // Discard an unreadable marker. It never grants access by itself.
  }
  return null;
}

export function matchesUser(profile, user) {
  return Boolean(user?.uid && profile?._id && profile.firebaseUid === user.uid);
}

export async function fetchProfile(role, user, client = axios) {
  const token = await user.getIdToken();
  const res = await client.get(API + '/api/' + role + '/profile', {
    headers: { Authorization: 'Bearer ' + token },
    timeout: 12000,
  });
  if (!matchesUser(res.data, user)) throw new Error('Profile did not match');
  return res.data;
}

export function profileError(role, error) {
  const status = error.response?.status;
  if (status === 404) return 'No ' + role + ' profile found. Check the portal or finish registration.';
  if (status === 401) return 'Your session could not be verified. Please sign in again.';
  if (status === 403) return 'This account belongs to the other portal. Switch login pages.';
  return 'Your profile could not be loaded. Please try again shortly.';
}
