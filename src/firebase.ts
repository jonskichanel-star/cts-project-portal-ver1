import { initializeApp, deleteApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  sendSignInLinkToEmail,
  isSignInWithEmailLink,
  signInWithEmailLink,
  type Auth
} from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'jonskichanel@gmail.com';
export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIREBASE_DATABASE_ID = firebaseConfig.firestoreDatabaseId;
export const EMAIL_FOR_SIGNIN_STORAGE_KEY = 'cts_email_for_signin_v1';
export const REMEMBER_DEVICE_STORAGE_KEY = 'cts_remember_device_v1';

// Initialize Firebase SDK with provisioned configuration
const app = initializeApp(firebaseConfig);

// CRITICAL: Always pass firebaseConfig.firestoreDatabaseId for named database support
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL
        })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function getSavedRememberDevice(): boolean {
  try {
    const raw = localStorage.getItem(REMEMBER_DEVICE_STORAGE_KEY);
    if (raw === null) return true;
    return raw !== 'false';
  } catch {
    return true;
  }
}

export function saveRememberDevicePreference(remember: boolean): void {
  try {
    localStorage.setItem(REMEMBER_DEVICE_STORAGE_KEY, remember ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

export function getSavedEmailForSignIn(): string {
  try {
    return localStorage.getItem(EMAIL_FOR_SIGNIN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function clearSavedEmailForSignIn(): void {
  try {
    localStorage.removeItem(EMAIL_FOR_SIGNIN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export async function signInWithGoogleFirebase(rememberDevice = true) {
  saveRememberDevicePreference(rememberDevice);
  // Keep signInWithPopup synchronous on the click gesture for default local persistence
  // so browser popup blockers (Chrome/Safari/Edge/iframes) do not block Google Sign-In.
  if (rememberDevice) {
    return signInWithPopup(auth, googleProvider);
  }
  try {
    await setPersistence(auth, browserSessionPersistence);
  } catch {
    // Fall back to default persistence if session persistence is unavailable
  }
  return signInWithPopup(auth, googleProvider);
}

export async function sendCompanyEmailLoginLink(email: string, rememberDevice = true) {
  const normalizedEmail = email.trim().toLowerCase();
  saveRememberDevicePreference(rememberDevice);
  const actionCodeSettings = {
    url: `${window.location.origin}${window.location.pathname}`,
    handleCodeInApp: true
  };
  await sendSignInLinkToEmail(auth, normalizedEmail, actionCodeSettings);
  try {
    localStorage.setItem(EMAIL_FOR_SIGNIN_STORAGE_KEY, normalizedEmail);
  } catch {
    // ignore storage errors
  }
  return normalizedEmail;
}

export function checkIsEmailLinkUrl(): boolean {
  try {
    return isSignInWithEmailLink(auth, window.location.href);
  } catch {
    return false;
  }
}

export async function completeCompanyEmailSignIn(email: string, rememberDevice = true) {
  const normalizedEmail = email.trim().toLowerCase();
  saveRememberDevicePreference(rememberDevice);
  await setPersistence(
    auth,
    rememberDevice ? browserLocalPersistence : browserSessionPersistence
  );
  const result = await signInWithEmailLink(auth, normalizedEmail, window.location.href);
  clearSavedEmailForSignIn();
  try {
    if (window.history && window.history.replaceState) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  } catch {
    // ignore history errors
  }
  return result;
}

export async function signInPortalWithFirebaseBridge(
  email: string,
  password: string,
  rememberDevice = true
) {
  saveRememberDevicePreference(rememberDevice);
  if (!rememberDevice) {
    try {
      await setPersistence(auth, browserSessionPersistence);
    } catch {
      // Fall back to default persistence if session persistence is unavailable
    }
  }
  return signInWithEmailAndPassword(auth, email, password);
}

/**
 * Isolated secondary Firebase Auth instance used ONLY by verified Master Admin
 * during one-click provisioning of portal accounts, without disturbing Master Admin's session.
 */
export function createSecondaryProvisionerAuth(): {
  secondaryApp: FirebaseApp;
  secondaryAuth: Auth;
  ensurePortalAuthUid: (email: string, password: string) => Promise<string>;
  cleanup: () => Promise<void>;
} {
  const secondaryApp = initializeApp(
    firebaseConfig,
    `cts-portal-provisioner-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  );
  const secondaryAuth = getAuth(secondaryApp);

  const ensurePortalAuthUid = async (email: string, password: string): Promise<string> => {
    try {
      const created = await createUserWithEmailAndPassword(secondaryAuth, email, password);
      return created.user.uid;
    } catch (err: unknown) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: string }).code)
          : '';
      if (code === 'auth/email-already-in-use') {
        const signedIn = await signInWithEmailAndPassword(secondaryAuth, email, password);
        return signedIn.user.uid;
      }
      throw err;
    }
  };

  const cleanup = async () => {
    try {
      await signOut(secondaryAuth);
    } catch {
      // ignore sign-out error on cleanup
    }
    try {
      await deleteApp(secondaryApp);
    } catch {
      // ignore deleteApp error on cleanup
    }
  };

  return { secondaryApp, secondaryAuth, ensurePortalAuthUid, cleanup };
}

export async function signOutGoogleFirebase() {
  return signOut(auth);
}

// Startup connectivity test per Firebase integration requirements
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
    // Other errors (e.g., permission-denied on unauthenticated startup) are expected
  }
}

void testConnection();
