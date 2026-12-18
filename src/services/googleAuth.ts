import { initializeApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

export const SCOPES = ['https://www.googleapis.com/auth/spreadsheets'];

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({
  prompt: 'select_account',
});

let isSigningIn = false;
let cachedAccessToken: string | null = null;

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      cachedAccessToken = null;
      if (onAuthFailure) onAuthFailure();
    }
  });
};

export type GoogleSignInResult =
  | {
      status: 'success';
      user: User;
      accessToken: string;
    }
  | {
      status: 'cancelled';
      reason: 'popup-closed' | 'popup-blocked' | 'cancelled-request';
    };

export const googleSignIn = async (): Promise<GoogleSignInResult> => {
  if (isSigningIn) {
    return { status: 'cancelled', reason: 'cancelled-request' };
  }

  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Failed to get Google Sheets access token from sign-in.');
    }
    cachedAccessToken = credential.accessToken;
    return {
      status: 'success',
      user: result.user,
      accessToken: cachedAccessToken,
    };
  } catch (error: unknown) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';

    if (code === 'auth/popup-closed-by-user') {
      return { status: 'cancelled', reason: 'popup-closed' };
    }
    if (code === 'auth/cancelled-popup-request') {
      return { status: 'cancelled', reason: 'cancelled-request' };
    }
    if (code === 'auth/popup-blocked') {
      return { status: 'cancelled', reason: 'popup-blocked' };
    }

    throw error;
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const clearAccessToken = () => {
  cachedAccessToken = null;
};

export const logout = async () => {
  await auth.signOut();
  cachedAccessToken = null;
};
