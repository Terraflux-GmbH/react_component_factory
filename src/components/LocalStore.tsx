// One of the key aspects of this module is to understand what all options are available for storing data locally in browser and what data needs to be stored.

/**
 * Browser Storage Options for Token Management
 * ===========================================
 * 
 * This table compares different storage mechanisms for handling authentication tokens, with considerations for persistence, cross-tab sharing, and security implications.
 * 
 * ===========================================
 *
 */

export const STORAGE_OPTIONS = {
  // Security-first recommendations for different token types
  ACCESS_TOKEN: 'in-memory',      // Best security practice
  REFRESH_TOKEN: 'sessionStorage', // Acceptable compromise
  USER_PREFERENCES: 'localStorage', // Non-sensitive data
  PKCE_DATA: 'sessionStorage'      // Short-lived auth data
} as const;

/*
┌─────────────────────────────────────────────────┬──────────────────────┬─────────────────┬─────────────────────────────────────┬──────────────────────────────────────────────────────────────────┐
│                    Option                       │     Persistence      │   Cross-tab?    │            XSS Exposure             │                        Notes / When to use                       │
├─────────────────────────────────────────────────┼──────────────────────┼─────────────────┼─────────────────────────────────────┼──────────────────────────────────────────────────────────────────┤
│ In-memory (React state/closure/module var)     │ ❌ (lost on reload)   │       ❌        │ ⚠️  (usable by injected script      │ **Best default for access token.**                              │
│                                                 │                      │                 │     while page is alive)            │ No disk footprint; simplest.                                    │
│                                                 │                      │                 │                                     │ Expect re-login or silent re-auth on reload.                   │
├─────────────────────────────────────────────────┼──────────────────────┼─────────────────┼─────────────────────────────────────┼──────────────────────────────────────────────────────────────────┤
│ SessionStorage                                  │ ✅ (for tab lifetime) │       ❌        │ ❌ (readable by JS)                  │ Keeps token across SPA reloads in the same tab.                 │
│                                                 │                      │                 │                                     │ Not shared across tabs/windows.                                 │
│                                                 │                      │                 │                                     │ **Good for refresh tokens & PKCE data.**                        │
├─────────────────────────────────────────────────┼──────────────────────┼─────────────────┼─────────────────────────────────────┼──────────────────────────────────────────────────────────────────┤
│ LocalStorage                                    │ ✅ (until cleared)    │       ✅        │ ❌ (readable by JS)                  │ Simple but highest persistent XSS risk.                         │
│                                                 │                      │                 │                                     │ **Avoid for tokens** unless you fully accept that risk.         │
│                                                 │                      │                 │                                     │ OK for user preferences, themes, etc.                           │
├─────────────────────────────────────────────────┼──────────────────────┼─────────────────┼─────────────────────────────────────┼──────────────────────────────────────────────────────────────────┤
│ IndexedDB (plain)                               │ ✅                   │       ✅        │ ❌ (readable by JS)                  │ Good API and capacity, but same XSS read risk as LocalStorage.  │
│                                                 │                      │                 │                                     │ Useful for large datasets, offline data.                        │
├─────────────────────────────────────────────────┼──────────────────────┼─────────────────┼─────────────────────────────────────┼──────────────────────────────────────────────────────────────────┤
│ IndexedDB (encrypted with WebCrypto;           │ ✅ (ciphertext at    │       ✅        │ ⚠️  (XSS can still *use* decrypt    │ Reduces "drive-by file" theft.                                  │
│ non-extractable key in memory)                  │    rest)             │                 │     if it runs)                     │ **Useful if you must persist a refresh token.**                 │
│                                                 │                      │                 │                                     │ Adds complexity but better security.                            │
├─────────────────────────────────────────────────┼──────────────────────┼─────────────────┼─────────────────────────────────────┼──────────────────────────────────────────────────────────────────┤
│ Service Worker memory                           │ ✅ (while SW active) │ ✅ (per origin) │ ⚠️  (harder to abuse, still         │ **Advanced pattern.** Can centralize token handling in SW;      │
│                                                 │                      │                 │     code-execution risk)            │ SPA fetches via `postMessage`.                                  │
│                                                 │                      │                 │                                     │ Best for high-security applications.                            │
├─────────────────────────────────────────────────┼──────────────────────┼─────────────────┼─────────────────────────────────────┼──────────────────────────────────────────────────────────────────┤
│ Cookie (non-HttpOnly)                           │ ✅                   │       ✅        │ ❌ (readable by JS)                  │ **Not recommended;** if cookies, you usually want HttpOnly      │
│                                                 │                      │                 │                                     │ (which SPA cannot read). Use server-side sessions instead.     │
└─────────────────────────────────────────────────┴──────────────────────┴─────────────────┴─────────────────────────────────────┴──────────────────────────────────────────────────────────────────┘
*/

/**
 * Security Recommendations by Token Type
 * =====================================
 */

export const TOKEN_SECURITY_GUIDE = {
  ACCESS_TOKEN: {
    recommended: 'in-memory',
    lifetime: '15-60 minutes',
    rationale: 'Short-lived, frequently used. In-memory storage prevents XSS theft.',
    fallback: 'sessionStorage (acceptable compromise for better UX)',
  },
  
  REFRESH_TOKEN: {
    recommended: 'sessionStorage',
    lifetime: '7-30 days',
    rationale: 'Longer-lived but less frequently accessed. SessionStorage balances security and UX.',
    alternative: 'encrypted IndexedDB for high-security apps',
  },
  
  ID_TOKEN: {
    recommended: 'in-memory or sessionStorage',
    lifetime: 'same as access token',
    rationale: 'Contains user profile info. Moderate sensitivity.',
  },
  
  PKCE_DATA: {
    recommended: 'sessionStorage',
    lifetime: '5-10 minutes (auth flow only)',
    rationale: 'Temporary auth flow data. Must survive page reloads during OAuth.',
  },
  
  USER_PREFERENCES: {
    recommended: 'localStorage',
    lifetime: 'indefinite',
    rationale: 'Non-sensitive data. User expects persistence across sessions.',
  }
} as const;

/**
 * Implementation Examples
 * ======================
 */

// ✅ RECOMMENDED: In-memory token storage
class SecureTokenStore {
  private accessToken: string | null = null;
  private refreshToken: string | null = null;
  
  setAccessToken(token: string) {
    this.accessToken = token; // In-memory only
  }
  
  setRefreshToken(token: string) {
    this.refreshToken = token;
    // Optionally persist refresh token in sessionStorage
    sessionStorage.setItem('refresh_token', token);
  }
  
  getAccessToken(): string | null {
    return this.accessToken; // Always from memory
  }
  
  getRefreshToken(): string | null {
    return this.refreshToken || sessionStorage.getItem('refresh_token');
  }
  
  clear() {
    this.accessToken = null;
    this.refreshToken = null;
    sessionStorage.removeItem('refresh_token');
  }
}

// ⚠️ ACCEPTABLE: SessionStorage for better UX
class SessionTokenStore {
  setTokens(tokens: { access_token: string; refresh_token?: string }) {
    sessionStorage.setItem('access_token', tokens.access_token);
    if (tokens.refresh_token) {
      sessionStorage.setItem('refresh_token', tokens.refresh_token);
    }
  }
  
  getAccessToken(): string | null {
    return sessionStorage.getItem('access_token');
  }
  
  clear() {
    sessionStorage.removeItem('access_token');
    sessionStorage.removeItem('refresh_token');
  }
}

export default {
  STORAGE_OPTIONS,
  TOKEN_SECURITY_GUIDE,
  SecureTokenStore,
  SessionTokenStore
};
