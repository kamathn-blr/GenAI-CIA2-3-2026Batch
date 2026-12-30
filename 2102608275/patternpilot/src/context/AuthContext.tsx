import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import type { SupportedLanguage } from '../../shared/patterns';
import { auth, googleProvider, testConnection } from '../lib/firebase';
import {
  ensureUserProfile,
  updateUserPreferredLanguage,
  type UserProfile,
} from '../lib/userData';
import { useToast } from './ToastContext';

export interface AppUser {
  uid: string;
  displayName: string | null;
  email: string | null;
  phoneNumber: string | null;
  photoURL: string | null;
  provider: 'google' | 'email';
}

interface AuthContextValue {
  user: AppUser | null;
  profile: UserProfile | null;
  authReady: boolean;
  profileReady: boolean;
  authBusy: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmailPassword: (email: string, password: string) => Promise<void>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<void>;
  signOutUser: () => Promise<void>;
  savePreferredLanguage: (language: SupportedLanguage) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export class AuthActionError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'AuthActionError';
    this.code = code;
  }
}

function getFirebaseAuthErrorCode(error: unknown): string {
  if (typeof error === 'object' && error && 'code' in error) {
    return String((error as { code: unknown }).code);
  }
  return '';
}

function mapFirebaseAuthError(error: unknown): string {
  const code = getFirebaseAuthErrorCode(error);
  switch (code) {
    case 'auth/user-not-found':
      return 'No account found for this email. Create an account first.';
    case 'auth/invalid-credential':
      return "Incorrect email or password. If you don't have an account yet, create one first.";
    case 'auth/wrong-password':
      return 'Incorrect password. Please try again.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    case 'auth/operation-not-allowed':
      return 'Email/password sign-in is not enabled in Firebase Console yet.';
    case 'auth/unauthorized-domain': {
      const host = window.location.hostname;
      return host.endsWith('.vercel.app') && host.split('-').length > 3
        ? 'This is a temporary Vercel preview URL. Open your permanent production domain (or add this hostname to Firebase Authorized Domains).'
        : `Add ${host} to Firebase Authorized Domains to enable sign-in here.`;
    }
    case 'auth/network-request-failed':
      return 'Network error. Please check your connection and try again.';
    default:
      return 'Could not complete that request. Please try again.';
  }
}

function toAppUser(firebaseUser: User, overrideDisplayName?: string): AppUser {
  const isGoogle = firebaseUser.providerData.some((p) => p.providerId === 'google.com');
  return {
    uid: firebaseUser.uid,
    displayName: overrideDisplayName || firebaseUser.displayName,
    email: firebaseUser.email,
    phoneNumber: firebaseUser.phoneNumber,
    photoURL: firebaseUser.photoURL,
    provider: isGoogle ? 'google' : 'email',
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const { showToast } = useToast();
  const [user, setUser] = useState<AppUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const pendingDisplayNameRef = useRef<string | null>(null);
  const profileRequestIdRef = useRef(0);

  useEffect(() => {
    void testConnection();
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      const requestId = ++profileRequestIdRef.current;

      if (!firebaseUser) {
        setUser(null);
        setProfile(null);
        setProfileReady(false);
        setAuthReady(true);
        return;
      }

      const preferredName = pendingDisplayNameRef.current || undefined;
      setUser(toAppUser(firebaseUser, preferredName));
      setAuthReady(true);
      setProfileReady(false);

      ensureUserProfile(firebaseUser, preferredName)
        .then((loadedProfile) => {
          if (profileRequestIdRef.current !== requestId) return;
          setProfile(loadedProfile);
          setUser((prev) =>
            prev && prev.uid === loadedProfile.uid && !prev.displayName
              ? { ...prev, displayName: loadedProfile.displayName }
              : prev
          );
          setProfileReady(true);
        })
        .catch(() => {
          if (profileRequestIdRef.current !== requestId) return;
          setProfileReady(false);
          showToast('Could not load your account profile. Please refresh.', 'error');
        });
    });

    return () => unsubscribe();
  }, [showToast]);

  const signInWithGoogle = useCallback(async () => {
    setAuthBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in successfully.');
    } catch (error) {
      const code = getFirebaseAuthErrorCode(error);
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      if (code === 'auth/popup-blocked') {
        showToast('Popup was blocked. Please allow popups and try again.', 'error');
        return;
      }
      if (
        code === 'auth/unauthorized-domain' ||
        code === 'auth/network-request-failed' ||
        code === 'auth/too-many-requests' ||
        code === 'auth/user-disabled' ||
        code === 'auth/operation-not-allowed'
      ) {
        showToast(mapFirebaseAuthError(error), 'error');
        return;
      }
      showToast('Could not sign in right now. Please try again.', 'error');
    } finally {
      setAuthBusy(false);
    }
  }, [showToast]);

  const signInWithEmailPassword = useCallback(
    async (email: string, password: string) => {
      setAuthBusy(true);
      try {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        showToast('Signed in successfully.');
      } catch (error) {
        throw new AuthActionError(getFirebaseAuthErrorCode(error), mapFirebaseAuthError(error));
      } finally {
        setAuthBusy(false);
      }
    },
    [showToast]
  );

  const registerWithEmail = useCallback(
    async (name: string, email: string, password: string) => {
      const trimmedName = name.trim();
      setAuthBusy(true);
      pendingDisplayNameRef.current = trimmedName || null;
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (trimmedName) {
          await updateProfile(cred.user, { displayName: trimmedName });
        }
        const requestId = ++profileRequestIdRef.current;
        const loadedProfile = await ensureUserProfile(cred.user, trimmedName || undefined);
        if (profileRequestIdRef.current === requestId) {
          setUser(toAppUser(cred.user, trimmedName || loadedProfile.displayName));
          setProfile(loadedProfile);
          setProfileReady(true);
        }
        showToast('Account created. Welcome!');
      } catch (error) {
        throw new AuthActionError(getFirebaseAuthErrorCode(error), mapFirebaseAuthError(error));
      } finally {
        pendingDisplayNameRef.current = null;
        setAuthBusy(false);
      }
    },
    [showToast]
  );

  const signOutUser = useCallback(async () => {
    setAuthBusy(true);
    try {
      await signOut(auth);
      setUser(null);
      setProfile(null);
      setProfileReady(false);
      showToast('Signed out.');
    } catch {
      showToast('Could not sign out. Please try again.', 'error');
    } finally {
      setAuthBusy(false);
    }
  }, [showToast]);

  const savePreferredLanguage = useCallback(
    async (language: SupportedLanguage) => {
      if (!user || !profileReady) return;
      const previous = profile?.preferredLanguage;
      setProfile((prev) => (prev ? { ...prev, preferredLanguage: language } : prev));
      try {
        await updateUserPreferredLanguage(user.uid, language);
      } catch {
        if (previous) {
          setProfile((prev) => (prev ? { ...prev, preferredLanguage: previous } : prev));
        }
        showToast('Could not save your language preference.', 'error');
      }
    },
    [user, profileReady, profile?.preferredLanguage, showToast]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      authReady,
      profileReady,
      authBusy,
      signInWithGoogle,
      signInWithEmailPassword,
      registerWithEmail,
      signOutUser,
      savePreferredLanguage,
    }),
    [
      user,
      profile,
      authReady,
      profileReady,
      authBusy,
      signInWithGoogle,
      signInWithEmailPassword,
      registerWithEmail,
      signOutUser,
      savePreferredLanguage,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
