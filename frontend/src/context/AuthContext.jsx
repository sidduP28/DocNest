import { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  browserSessionPersistence, createUserWithEmailAndPassword, onAuthStateChanged,
  setPersistence, signInWithEmailAndPassword, signInWithPopup, signOut,
} from 'firebase/auth';
import { auth, googleProvider, getFirebaseError } from '../utils/firebase';
import { fetchProfile, forgetSession, matchesUser, profileError, rememberSession, savedRole } from './session';

const AuthContext = createContext(null);

// Firebase has one current user. Both portals share that lifecycle.
export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [restoreError, setRestoreError] = useState('');
  const [pendingPatient, setPendingPatient] = useState(null);
  const version = useRef(0);

  useEffect(() => {
    let initial = true;
    const stop = onAuthStateChanged(auth, async user => {
      const restore = initial;
      initial = false;
      if (!user) {
        forgetSession();
        setSession(null);
        setPendingPatient(null);
        setLoading(false);
        return;
      }
      setSession(prev => prev?.user.uid === user.uid ? prev : null);
      // Explicit sign-ins load their own profile exactly once.
      if (!restore) return;
      const role = savedRole(user.uid);
      const current = version.current;
      try {
        if (role) {
          const profile = await fetchProfile(role, user);
          if (current === version.current && auth.currentUser?.uid === user.uid) {
            setSession({ user, role, profile });
          }
        } else {
          await signOut(auth);
        }
      } catch (error) {
        if (current === version.current) {
          setRestoreError(profileError(role, error));
          forgetSession();
          await signOut(auth).catch(() => {});
        }
      } finally {
        if (current === version.current) setLoading(false);
      }
    });
    return () => { version.current++; stop(); };
  }, []);

  async function logout() {
    version.current++;
    forgetSession();
    setPendingPatient(null);
    setSession(null);
    setRestoreError('');
    setLoading(false);
    await signOut(auth);
  }

  function accept(role, user, profile) {
    if (!matchesUser(profile, user) || auth.currentUser?.uid !== user.uid) {
      throw new Error('Session changed');
    }
    rememberSession(role, user.uid);
    setSession({ role, user, profile });
    setPendingPatient(null);
  }

  async function login(role, email, password, google = false) {
    const current = ++version.current;
    setRestoreError('');
    setPendingPatient(null);
    forgetSession();
    setSession(null);
    let user;
    try {
      await setPersistence(auth, browserSessionPersistence);
      const credentials = google
        ? await signInWithPopup(auth, googleProvider)
        : await signInWithEmailAndPassword(auth, email.trim(), password);
      user = credentials.user;
      const profile = await fetchProfile(role, user);
      if (current !== version.current) return { success: false, error: 'Session changed.' };
      accept(role, user, profile);
      return { success: true };
    } catch (error) {
      if (current !== version.current) return { success: false, error: 'Session changed.' };
      if (google && user && error.response?.status === 404) {
        setPendingPatient(user);
        return { success: false, completeRegistration: true };
      }
      await signOut(auth).catch(() => {});
      return { success: false, error: user ? profileError(role, error) : getFirebaseError(error.code) };
    } finally {
      if (current === version.current) setLoading(false);
    }
  }

  async function register(role, email, password) {
    try {
      setRestoreError('');
      await setPersistence(auth, browserSessionPersistence);
      let user = role === 'patient' ? pendingPatient : null;
      if (!user) {
        try {
          user = (await createUserWithEmailAndPassword(auth, email.trim(), password)).user;
        } catch (error) {
          if (error.code !== 'auth/email-already-in-use') throw error;
          // A previous registration may have stopped after Firebase created the account.
          user = (await signInWithEmailAndPassword(auth, email.trim(), password)).user;
        }
      }
      return { success: true, token: await user.getIdToken(), user };
    } catch (error) {
      return { success: false, error: getFirebaseError(error.code) };
    }
  }

  function updateProfile(role, profile) {
    setSession(prev => prev?.role === role && prev.profile._id === profile?._id
      ? { ...prev, profile: { ...prev.profile, ...profile, firebaseUid: prev.user.uid } } : prev);
  }

  return (
    <AuthContext.Provider value={{ session, loading, restoreError, pendingPatient, login, register, logout, accept, updateProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function usePortal(role) {
  const ctx = useContext(AuthContext);
  const session = ctx.session?.role === role ? ctx.session : null;
  return {
    ...ctx,
    session,
    firebaseUser: session?.user,
    getToken: () => session?.user.getIdToken(),
    login: (email, password) => ctx.login(role, email, password),
    register: (email, password) => ctx.register(role, email, password),
    loginWithGoogle: () => ctx.login('patient', null, null, true),
  };
}
