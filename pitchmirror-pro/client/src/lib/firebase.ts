import type { Auth } from "firebase/auth";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
};

export const firebaseEnabled = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    firebaseConfig.appId,
);

const EMAIL_STORAGE_KEY = "pm.firebase.email";

let auth: Auth | null = null;
let sdk: {
  app: typeof import("firebase/app");
  auth: typeof import("firebase/auth");
} | null = null;

async function loadSdk() {
  if (!sdk) {
    sdk = {
      app: await import("firebase/app"),
      auth: await import("firebase/auth"),
    };
  }
  return sdk;
}

async function firebaseAuth(): Promise<Auth> {
  if (!firebaseEnabled) throw new Error("Firebase is not configured.");
  if (!auth) {
    const modules = await loadSdk();
    const app = modules.app.getApps()[0] ?? modules.app.initializeApp(firebaseConfig as Record<string, string>);
    auth = modules.auth.getAuth(app);
  }
  return auth;
}

export async function googleIdToken(): Promise<string> {
  const modules = await loadSdk();
  const provider = new modules.auth.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const result = await modules.auth.signInWithPopup(await firebaseAuth(), provider);
  return result.user.getIdToken();
}

export async function sendEmailSignInLink(
  email: string,
  inviteCode?: string,
): Promise<void> {
  const modules = await loadSdk();
  const params = new URLSearchParams({ emailSignIn: "1" });
  const url = inviteCode
    ? `${window.location.origin}/?${new URLSearchParams({
        emailSignIn: "1",
        invite: inviteCode,
      }).toString()}`
    : `${window.location.origin}/org?${params.toString()}`;
  await modules.auth.sendSignInLinkToEmail(await firebaseAuth(), email, {
    url,
    handleCodeInApp: true,
  });
  window.localStorage.setItem(EMAIL_STORAGE_KEY, email);
}

export async function completeEmailSignIn(): Promise<string | null> {
  if (!firebaseEnabled) return null;
  if (!emailAttempt) emailAttempt = completeEmailSignInOnce();
  return emailAttempt;
}

let emailAttempt: Promise<string | null> | null = null;

function clearEmailLinkParams(): void {
  const url = new URL(window.location.href);
  for (const key of ["apiKey", "oobCode", "mode", "lang", "emailSignIn"]) {
    url.searchParams.delete(key);
  }
  window.history.replaceState({}, document.title, url.toString());
}

async function completeEmailSignInOnce(): Promise<string | null> {
  const modules = await loadSdk();
  const current = await firebaseAuth();
  if (!modules.auth.isSignInWithEmailLink(current, window.location.href)) return null;
  let email = window.localStorage.getItem(EMAIL_STORAGE_KEY);
  if (!email) {
    email = window.prompt("Confirm the email address you used for the sign-in link:") ?? "";
  }
  if (!email) return null;
  const result = await modules.auth.signInWithEmailLink(current, email, window.location.href);
  window.localStorage.removeItem(EMAIL_STORAGE_KEY);
  clearEmailLinkParams();
  return result.user.getIdToken();
}
