const BIOMETRIC_CRED_ID_KEY = 'shop_app_biometric_cred_id';
const BIOMETRIC_PUBLIC_KEY_KEY = 'shop_app_biometric_public_key';
const BIOMETRIC_ALG_KEY = 'shop_app_biometric_alg';
const BIOMETRIC_USER_ID_KEY = 'shop_app_biometric_user_id';
const BIOMETRIC_AUTO_MOBILE_KEY = 'shop_app_biometric_auto_mobile';

export interface BiometricStatus {
  isMobile: boolean;
  isSecureContext: boolean;
  isSupported: boolean;
  isPlatformAvailable: boolean;
  isEnrolled: boolean;
  autoPromptOnMobile: boolean;
}

export interface BiometricResult {
  ok: boolean;
  error?: string;
  notAllowed?: boolean;
  cancelled?: boolean;
}

/**
 * Detects whether the app is currently running on a mobile or tablet device.
 */
export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const navWithUAData = navigator as Navigator & {
    userAgentData?: { mobile?: boolean };
  };
  if (navWithUAData.userAgentData?.mobile) {
    return true;
  }
  const ua = navigator.userAgent || '';
  const isMobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  const isIPadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return isMobileUA || isIPadOS;
}

export function isBiometricContextSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.isSecureContext === true &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.credentials !== 'undefined'
  );
}

export async function isPlatformAuthenticatorAvailable(): Promise<boolean> {
  if (!isBiometricContextSupported()) return false;
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export function isFingerprintEnrolled(): boolean {
  if (typeof localStorage === 'undefined') return false;
  return Boolean(localStorage.getItem(BIOMETRIC_CRED_ID_KEY));
}

export function getAutoPromptOnMobile(): boolean {
  if (typeof localStorage === 'undefined') return true;
  const val = localStorage.getItem(BIOMETRIC_AUTO_MOBILE_KEY);
  return val === null ? true : val === 'true';
}

export function setAutoPromptOnMobile(enabled: boolean): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(BIOMETRIC_AUTO_MOBILE_KEY, enabled ? 'true' : 'false');
}

export async function getBiometricStatus(): Promise<BiometricStatus> {
  const isMobile = isMobileDevice();
  const secureContext = typeof window !== 'undefined' ? window.isSecureContext === true : false;
  const isSupported = isBiometricContextSupported();
  const isPlatformAvailable = isSupported ? await isPlatformAuthenticatorAvailable() : false;

  return {
    isMobile,
    isSecureContext: secureContext,
    isSupported,
    isPlatformAvailable,
    isEnrolled: isFingerprintEnrolled(),
    autoPromptOnMobile: getAutoPromptOnMobile(),
  };
}

function bufferToBase64Url(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUint8Array(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
  const binary = atob(padded);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function getOrCreateUserId(): Uint8Array<ArrayBuffer> {
  const existing = localStorage.getItem(BIOMETRIC_USER_ID_KEY);
  if (existing) {
    return base64UrlToUint8Array(existing);
  }
  const buffer = new ArrayBuffer(16);
  const bytes = new Uint8Array(buffer);
  crypto.getRandomValues(bytes);
  localStorage.setItem(BIOMETRIC_USER_ID_KEY, bufferToBase64Url(bytes));
  return bytes;
}

function randomChallenge(): Uint8Array<ArrayBuffer> {
  const buffer = new ArrayBuffer(32);
  const bytes = new Uint8Array(buffer);
  crypto.getRandomValues(bytes);
  return bytes;
}

/**
 * Converts an ASN.1 DER-encoded ECDSA signature into raw 64-byte IEEE P1363 (r || s)
 * format required by Web Crypto ECDSA verification for P-256.
 */
function derToP1363(der: Uint8Array): Uint8Array<ArrayBuffer> | null {
  if (der.length < 8 || der[0] !== 0x30) return null;
  let offset = 2;
  if (der[1] & 0x80) {
    const lenBytes = der[1] & 0x7f;
    offset = 2 + lenBytes;
  }
  if (offset >= der.length || der[offset] !== 0x02) return null;
  const rLen = der[offset + 1];
  const rStart = offset + 2;
  const rEnd = rStart + rLen;
  if (rEnd >= der.length || der[rEnd] !== 0x02) return null;

  const sLen = der[rEnd + 1];
  const sStart = rEnd + 2;
  const sEnd = sStart + sLen;
  if (sEnd > der.length) return null;

  const rBytes = der.slice(rStart, rEnd);
  const sBytes = der.slice(sStart, sEnd);

  const out = new Uint8Array(new ArrayBuffer(64));
  const copyComponent = (src: Uint8Array, destOffset: number) => {
    let start = 0;
    while (start < src.length && src[start] === 0) {
      start++;
    }
    const trimmed = src.slice(start);
    if (trimmed.length > 32) return false;
    out.set(trimmed, destOffset + (32 - trimmed.length));
    return true;
  };

  if (!copyComponent(rBytes, 0) || !copyComponent(sBytes, 32)) {
    return null;
  }
  return out;
}

async function verifyAssertionSignature(
  authData: Uint8Array,
  clientDataJSON: ArrayBuffer,
  signature: ArrayBuffer,
  spkiBase64Url: string,
  alg: number
): Promise<boolean> {
  try {
    const spkiBytes = base64UrlToUint8Array(spkiBase64Url);
    const clientDataHash = new Uint8Array(await crypto.subtle.digest('SHA-256', clientDataJSON));
    const signedData = new Uint8Array(new ArrayBuffer(authData.length + clientDataHash.length));
    signedData.set(authData, 0);
    signedData.set(clientDataHash, authData.length);

    if (alg === -7) {
      const key = await crypto.subtle.importKey(
        'spki',
        spkiBytes,
        { name: 'ECDSA', namedCurve: 'P-256' },
        false,
        ['verify']
      );
      const rawSig = derToP1363(new Uint8Array(signature));
      if (!rawSig) return false;
      return await crypto.subtle.verify(
        { name: 'ECDSA', hash: 'SHA-256' },
        key,
        rawSig,
        signedData
      );
    }

    if (alg === -257) {
      const key = await crypto.subtle.importKey(
        'spki',
        spkiBytes,
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        false,
        ['verify']
      );
      return await crypto.subtle.verify(
        { name: 'RSASSA-PKCS1-v1_5' },
        key,
        signature,
        signedData
      );
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * Registers the device's platform biometric (fingerprint / Face ID / screen lock)
 * using WebAuthn so future locks can prompt and match the fingerprint.
 */
export async function registerFingerprint(): Promise<BiometricResult> {
  if (!isBiometricContextSupported()) {
    return {
      ok: false,
      error: window.isSecureContext
        ? 'Biometric authentication is not supported in this browser.'
        : 'Fingerprint lock requires HTTPS (or localhost).',
    };
  }

  const available = await isPlatformAuthenticatorAvailable();
  if (!available) {
    return {
      ok: false,
      error: 'No fingerprint or biometric lock is set up on this device.',
    };
  }

  try {
    const challenge = randomChallenge();
    const userId = getOrCreateUserId();
    const rpId = window.location.hostname;

    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: {
          name: 'Shop Contact Manager',
          id: rpId,
        },
        user: {
          id: userId,
          name: 'shop-owner',
          displayName: 'Shop Owner',
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 60000,
        attestation: 'none',
      },
    })) as PublicKeyCredential | null;

    if (!credential || !credential.rawId) {
      return { ok: false, error: 'Fingerprint registration did not complete.' };
    }

    const response = credential.response as AuthenticatorAttestationResponse & {
      getAuthenticatorData?: () => ArrayBuffer;
      getPublicKey?: () => ArrayBuffer | null;
      getPublicKeyAlgorithm?: () => number;
    };

    // Check User Verified flag when exposed by browser
    if (typeof response.getAuthenticatorData === 'function') {
      const authData = new Uint8Array(response.getAuthenticatorData());
      if (authData.length >= 33) {
        const flags = authData[32];
        const isUserVerified = (flags & 0x04) !== 0;
        if (!isUserVerified) {
          return {
            ok: false,
            error: 'Biometric user verification was not completed.',
          };
        }
      }
    }

    const credId = bufferToBase64Url(credential.rawId);
    localStorage.setItem(BIOMETRIC_CRED_ID_KEY, credId);

    if (
      typeof response.getPublicKey === 'function' &&
      typeof response.getPublicKeyAlgorithm === 'function'
    ) {
      const spki = response.getPublicKey();
      const alg = response.getPublicKeyAlgorithm();
      if (spki && (alg === -7 || alg === -257)) {
        localStorage.setItem(BIOMETRIC_PUBLIC_KEY_KEY, bufferToBase64Url(spki));
        localStorage.setItem(BIOMETRIC_ALG_KEY, String(alg));
      } else {
        localStorage.removeItem(BIOMETRIC_PUBLIC_KEY_KEY);
        localStorage.removeItem(BIOMETRIC_ALG_KEY);
      }
    }

    return { ok: true };
  } catch (err) {
    const domErr = err as DOMException;
    if (domErr?.name === 'NotAllowedError' || domErr?.name === 'AbortError') {
      return {
        ok: false,
        cancelled: true,
        error: 'Fingerprint setup was cancelled or timed out.',
      };
    }
    return {
      ok: false,
      error: domErr?.message || 'Failed to set up fingerprint lock.',
    };
  }
}

/**
 * Prompts the device fingerprint sensor and verifies that the returned assertion
 * matches the registered credential, origin, challenge, RP ID hash, user-verified flag,
 * and cryptographic signature (when supported).
 */
export async function verifyFingerprint(): Promise<BiometricResult> {
  const storedCredId = localStorage.getItem(BIOMETRIC_CRED_ID_KEY);
  if (!storedCredId) {
    return { ok: false, error: 'Fingerprint is not set up on this device.' };
  }

  if (!isBiometricContextSupported()) {
    return { ok: false, error: 'Fingerprint authentication is unavailable here. Use PIN.' };
  }

  try {
    const challenge = randomChallenge();
    const expectedChallenge = bufferToBase64Url(challenge);
    const credBytes = base64UrlToUint8Array(storedCredId);
    const rpId = window.location.hostname;

    const assertion = (await navigator.credentials.get({
      publicKey: {
        challenge,
        rpId,
        allowCredentials: [
          {
            id: credBytes,
            type: 'public-key',
            transports: ['internal'],
          },
        ],
        userVerification: 'required',
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;

    if (!assertion) {
      return { ok: false, error: 'Fingerprint did not match.' };
    }

    // 1. Verify credential ID matches stored credential
    const returnedCredId = bufferToBase64Url(assertion.rawId);
    if (returnedCredId !== storedCredId) {
      return { ok: false, error: 'Fingerprint credential mismatch.' };
    }

    const response = assertion.response as AuthenticatorAssertionResponse;

    // 2. Verify clientDataJSON type, challenge, and origin
    const clientDataText = new TextDecoder().decode(response.clientDataJSON);
    const clientData = JSON.parse(clientDataText) as {
      type?: string;
      challenge?: string;
      origin?: string;
    };

    if (
      clientData.type !== 'webauthn.get' ||
      clientData.challenge !== expectedChallenge ||
      clientData.origin !== window.location.origin
    ) {
      return { ok: false, error: 'Fingerprint verification check failed.' };
    }

    // 3. Verify authenticatorData length, RP ID hash, UP flag, and UV (User Verified) flag
    const authData = new Uint8Array(response.authenticatorData);
    if (authData.length < 37) {
      return { ok: false, error: 'Invalid biometric response data.' };
    }

    const expectedRpHash = new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(rpId))
    );
    for (let i = 0; i < 32; i++) {
      if (authData[i] !== expectedRpHash[i]) {
        return { ok: false, error: 'Fingerprint domain verification failed.' };
      }
    }

    const flags = authData[32];
    const isUserPresent = (flags & 0x01) !== 0;
    const isUserVerified = (flags & 0x04) !== 0;
    if (!isUserPresent || !isUserVerified) {
      return { ok: false, error: 'Fingerprint did not verify user identity.' };
    }

    // 4. Verify cryptographic signature if public key was saved during registration
    const spki = localStorage.getItem(BIOMETRIC_PUBLIC_KEY_KEY);
    const algStr = localStorage.getItem(BIOMETRIC_ALG_KEY);
    if (spki && algStr) {
      const sigValid = await verifyAssertionSignature(
        authData,
        response.clientDataJSON,
        response.signature,
        spki,
        Number(algStr)
      );
      if (!sigValid) {
        return { ok: false, error: 'Fingerprint signature did not match.' };
      }
    }

    return { ok: true };
  } catch (err) {
    const domErr = err as DOMException;
    if (domErr?.name === 'NotAllowedError') {
      return {
        ok: false,
        notAllowed: true,
        cancelled: true,
        error: 'Fingerprint was not matched or was cancelled. Try again or enter PIN.',
      };
    }
    if (domErr?.name === 'InvalidStateError') {
      return {
        ok: false,
        error: 'Saved fingerprint is no longer valid. Please unlock with PIN and re-setup in Settings.',
      };
    }
    return {
      ok: false,
      error: domErr?.message || 'Fingerprint verification failed. Please enter PIN.',
    };
  }
}

export function removeFingerprint(): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.removeItem(BIOMETRIC_CRED_ID_KEY);
  localStorage.removeItem(BIOMETRIC_PUBLIC_KEY_KEY);
  localStorage.removeItem(BIOMETRIC_ALG_KEY);
}
