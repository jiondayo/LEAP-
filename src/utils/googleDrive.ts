import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { AppProgressData, DriveUserInfo } from '../types/vocab';
import { sanitizeProgressData } from './storage';

export const DRIVE_PROGRESS_FILENAME = 'leap_tank_app_progress.json';
export const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';

const firebaseApp = initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);
const googleProvider = new GoogleAuthProvider();
googleProvider.addScope(DRIVE_FILE_SCOPE);

interface GoogleTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

interface GoogleAccountsOAuth2 {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (response: GoogleTokenResponse) => void;
    error_callback?: (error: { type?: string; message?: string }) => void;
  }) => GoogleTokenClient;
  revoke: (token: string, done?: () => void) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: GoogleAccountsOAuth2;
      };
    };
  }
}

// Strictly in-memory token storage (never written to localStorage/sessionStorage)
let inMemoryToken: string | null = null;
let tokenExpiresAt = 0;
let isSigningIn = false;
let gsiLoadPromise: Promise<void> | null = null;

export function getInMemoryDriveToken(): string | null {
  if (!inMemoryToken) return null;
  if (Date.now() >= tokenExpiresAt - 15_000) {
    inMemoryToken = null;
    tokenExpiresAt = 0;
    return null;
  }
  return inMemoryToken;
}

export function initDriveAuthListener(onSignedOut: () => void): () => void {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (!user && !isSigningIn) {
      inMemoryToken = null;
      tokenExpiresAt = 0;
      onSignedOut();
    }
  });
}

export async function signInWithFirebaseDrive(): Promise<{
  accessToken: string;
  userInfo: DriveUserInfo;
}> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Googleドライブのアクセストークンを取得できませんでした。');
    }
    inMemoryToken = credential.accessToken;
    tokenExpiresAt = Date.now() + 55 * 60 * 1000;
    return {
      accessToken: credential.accessToken,
      userInfo: {
        displayName: result.user.displayName ?? undefined,
        emailAddress: result.user.email ?? undefined,
        photoLink: result.user.photoURL ?? undefined,
      },
    };
  } finally {
    isSigningIn = false;
  }
}

export async function signOutDrive(): Promise<void> {
  const token = inMemoryToken;
  inMemoryToken = null;
  tokenExpiresAt = 0;
  if (token && window.google?.accounts?.oauth2) {
    try {
      window.google.accounts.oauth2.revoke(token);
    } catch {
      // ignore revoke errors
    }
  }
  try {
    await auth.signOut();
  } catch {
    // ignore signOut errors
  }
}

export function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('ブラウザ環境ではありません。'));
  }
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gsiLoadPromise) {
    return gsiLoadPromise;
  }

  gsiLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => {
          gsiLoadPromise = null;
          reject(new Error('Googleログインスクリプトの読み込みに失敗しました。'));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gsiLoadPromise = null;
      reject(
        new Error('Google Identity Services を読み込めませんでした。通信状態を確認してください。')
      );
    };
    document.head.appendChild(script);
  });

  return gsiLoadPromise;
}

export async function signInWithGoogleDrive(clientId: string): Promise<string> {
  const trimmed = clientId.trim();
  if (!trimmed) {
    throw new Error('Google クライアントIDが設定されていません。');
  }

  await loadGoogleIdentityScript();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google認証クライアントの初期化に失敗しました。');
  }

  return new Promise<string>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: trimmed,
      scope: DRIVE_FILE_SCOPE,
      callback: (res) => {
        if (res.error || !res.access_token) {
          reject(new Error(res.error_description || res.error || 'ログインがキャンセルされました。'));
          return;
        }
        inMemoryToken = res.access_token;
        const ttlSec = typeof res.expires_in === 'number' ? res.expires_in : 3600;
        tokenExpiresAt = Date.now() + ttlSec * 1000;
        resolve(res.access_token);
      },
      error_callback: (err) => {
        reject(new Error(err?.message || 'Google認証ウィンドウが開けませんでした。'));
      },
    });

    client.requestAccessToken({ prompt: '' });
  });
}

export class DriveAuthExpiredError extends Error {
  constructor() {
    super('Googleログインの有効期限が切れました。再度ログインしてください。');
    this.name = 'DriveAuthExpiredError';
  }
}

async function driveFetch(url: string, accessToken: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.headers ?? {}),
    },
  });
  if (res.status === 401) {
    inMemoryToken = null;
    tokenExpiresAt = 0;
    throw new DriveAuthExpiredError();
  }
  return res;
}

export async function fetchDriveUserInfo(accessToken: string): Promise<DriveUserInfo> {
  const res = await driveFetch(
    'https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress,photoLink)',
    accessToken
  );
  if (!res.ok) {
    return {};
  }
  const json = (await res.json()) as { user?: DriveUserInfo };
  return json.user ?? {};
}

export async function findDriveProgressFile(
  accessToken: string
): Promise<{ id: string; modifiedTime?: string } | null> {
  const q = encodeURIComponent(
    `name='${DRIVE_PROGRESS_FILENAME}' and trashed=false`
  );
  const url = `https://www.googleapis.com/drive/v3/files?q=${q}&spaces=drive&fields=files(id,name,modifiedTime)&orderBy=modifiedTime desc&pageSize=1`;
  const res = await driveFetch(url, accessToken);
  if (!res.ok) {
    throw new Error(`Drive検索エラー (${res.status})`);
  }
  const data = (await res.json()) as {
    files?: Array<{ id: string; name: string; modifiedTime?: string }>;
  };
  const file = data.files?.[0];
  return file ? { id: file.id, modifiedTime: file.modifiedTime } : null;
}

export async function downloadDriveProgressFile(
  accessToken: string,
  fileId: string
): Promise<AppProgressData | null> {
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    accessToken
  );
  if (!res.ok) {
    throw new Error(`Driveダウンロードエラー (${res.status})`);
  }
  const raw = await res.json();
  return sanitizeProgressData(raw);
}

export async function uploadDriveProgressFile(
  accessToken: string,
  data: AppProgressData,
  knownFileId?: string | null
): Promise<{ fileId: string; modifiedTime?: string }> {
  let fileId = knownFileId ?? null;
  if (!fileId) {
    const existing = await findDriveProgressFile(accessToken);
    fileId = existing?.id ?? null;
  }

  const jsonBody = JSON.stringify(data, null, 2);

  if (fileId) {
    const res = await driveFetch(
      `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(
        fileId
      )}?uploadType=media&fields=id,modifiedTime`,
      accessToken,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json; charset=UTF-8',
        },
        body: jsonBody,
      }
    );
    if (!res.ok) {
      throw new Error(`Drive更新エラー (${res.status})`);
    }
    const updated = (await res.json()) as { id: string; modifiedTime?: string };
    return { fileId: updated.id, modifiedTime: updated.modifiedTime };
  }

  const boundary = 'leap_tank_multipart_boundary_2026';
  const metadata = JSON.stringify({
    name: DRIVE_PROGRESS_FILENAME,
    mimeType: 'application/json',
  });

  const multipartBody =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${metadata}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${jsonBody}\r\n` +
    `--${boundary}--`;

  const res = await driveFetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,modifiedTime',
    accessToken,
    {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );
  if (!res.ok) {
    throw new Error(`Drive作成エラー (${res.status})`);
  }
  const created = (await res.json()) as { id: string; modifiedTime?: string };
  return { fileId: created.id, modifiedTime: created.modifiedTime };
}
