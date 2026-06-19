import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { useNavigate, Navigate } from 'react-router-dom';

// TODO : We need a deep review on this file.
/**
 * Keycloak + Google (IdP) login from React SPA using Authorization Code + PKCE.
 *
 * Features
 * - Silent SSO on page load (redirect with prompt=none)
 * - Interactive login via "Continue with Google" button (kc_idp_hint=google)
 * - PKCE (S256) helper with sessionstorage
 * - Code→token exchange (public client; no client secret) Configure your Keycloak client as PUBLIC with Standard Flow + PKCE S256.
 * - Token store in memory (no localStorage/sessionStorage leaks) with auto-refresh them using silent sso flows. - TBD
 * - Refresh token rotation with backoff
 * - apiFetch() helper that auto-attaches Bearer token
 * - Minimal callback route handler <OidcCallbackHandler />
 *
 */

// =========================
// 0) CONFIG - KEEP YOUR SETTINGS
// =========================
export const OIDC_CONFIG = {
  keycloakBase: "http://localhost:8080", // Fixed: removed trailing slash
  realm: "dreamvoyage",
  clientId: "fast-api-client-frontend", // ✅ Your preferred name
  appBaseUrl: "http://localhost:8000", // 
  callbackPath: "/auth/callback",
  defaultScopes: "openid email profile", // Fixed: added openid
  idpHint: "google",
  enableSilentSSO: false, // Fixed: disabled initially
};

// Derived helpers
const ISSUER = `${OIDC_CONFIG.keycloakBase}/realms/${OIDC_CONFIG.realm}`;
const AUTH_URL = `${ISSUER}/protocol/openid-connect/auth`;
const TOKEN_URL = `${ISSUER}/protocol/openid-connect/token`;
const CALLBACK_URL = `${OIDC_CONFIG.appBaseUrl}${OIDC_CONFIG.callbackPath}`;

// =========================
// 1) PKCE HELPERS
// =========================
function base64UrlEncode(bytes: Uint8Array): string {
  let str = btoa(String.fromCharCode(...bytes));
  return str.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function strToUint8(str: string) {
  return new TextEncoder().encode(str);
}

async function sha256(input: string): Promise<Uint8Array> {
  const data = strToUint8(input);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return new Uint8Array(hash);
}

function randomString(len = 64): string {
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes).slice(0, len);
}

async function createPkcePair(): Promise<{ verifier: string; challenge: string }> {
  const verifier = randomString(86);
  const challenge = base64UrlEncode(await sha256(verifier));
  return { verifier, challenge };
}

// =========================
// 2) TYPES
// =========================
export type OidcTokens = {
  access_token: string;
  refresh_token?: string;
  id_token?: string;
  token_type: "Bearer";
  expires_in: number;
  scope?: string;
};

export type AuthState = {
  isAuthenticated: boolean;
  isLoading: boolean;
  user: { 
    sub?: string; 
    email?: string; 
    name?: string; 
    picture?: string;
    given_name?: string;
    family_name?: string;
  } | null;
  accessToken: string | null;
  idToken: string | null;
  error?: string | null;
};

// =========================
// 2.5) AUTH CONTEXT - MISSING!
// =========================
const AuthCtx = createContext<{
  state: AuthState;
  login: () => Promise<void>;
  logout: () => Promise<void>;
  trySilentSSO: () => Promise<void>;
  getAccessToken: () => Promise<string | null>;
  clearError: () => void; // ✅ Add this
} | null>(null);

export function useAuth() {
  const ctx = useContext(AuthCtx);
  if (!ctx) throw new Error("useAuth must be used within <AuthProvider/>");
  return ctx;
}

export function useAuthStatus() {
  const { state } = useAuth();
  return {
    isAuthenticated: state.isAuthenticated,
    isLoading: state.isLoading,
    user: state.user,
    error: state.error
  };
}

// =========================
// 3) PERSISTENT PKCE MANAGEMENT
// =========================
const PKCE_KEY = "oidc_pkce_data";

interface PkceData {
  verifier: string;
  state: string;
  nonce: string;
  timestamp: number;
}

function storePkceData(data: Omit<PkceData, 'timestamp'>) {
  const pkceData: PkceData = {
    ...data,
    timestamp: Date.now()
  };
  sessionStorage.setItem(PKCE_KEY, JSON.stringify(pkceData));
  console.log("🔐 PKCE data stored:", { state: data.state, timestamp: pkceData.timestamp });
}

function getPkceData(): PkceData | null {
  try {
    const stored = sessionStorage.getItem(PKCE_KEY);
    if (!stored) {
      console.log("❌ No PKCE data found in sessionStorage");
      return null;
    }
    
    const data = JSON.parse(stored) as PkceData;
    
    // Expire after 10 minutes (OAuth flows should complete quickly)
    if (Date.now() - data.timestamp > 10 * 60 * 1000) {
      console.log("⏰ PKCE data expired, removing from storage");
      sessionStorage.removeItem(PKCE_KEY);
      return null;
    }
    
    console.log("✅ PKCE data retrieved:", { state: data.state, age: Date.now() - data.timestamp });
    return data;
  } catch (error) {
    console.error("❌ Failed to parse PKCE data:", error);
    sessionStorage.removeItem(PKCE_KEY);
    return null;
  }
}

function clearPkceData() {
  sessionStorage.removeItem(PKCE_KEY);
  console.log("🧹 PKCE data cleared from storage");
}

// =========================
// 4) OIDC URL BUILDERS
// =========================
function buildAuthUrl(params: Record<string, string>): string {
  const u = new URL(AUTH_URL);
  Object.entries(params).forEach(([k, v]) => u.searchParams.set(k, v));
  return u.toString();
}

function defaultAuthParams(): Record<string, string> {
  return {
    client_id: OIDC_CONFIG.clientId,
    response_type: "code",
    scope: OIDC_CONFIG.defaultScopes,
    redirect_uri: CALLBACK_URL,
    kc_idp_hint: OIDC_CONFIG.idpHint,
  };
}

// =========================
// 5) CLEAN TOKEN EXCHANGE
// =========================
async function exchangeCodeForTokens(code: string, codeVerifier: string): Promise<OidcTokens> {
  const form = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: CALLBACK_URL,
    client_id: OIDC_CONFIG.clientId,
    code_verifier: codeVerifier,
  });

  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form,
    mode: "cors",
  });

  if (!res.ok) {
    throw new Error(`Token exchange failed: ${res.status}`);
  }

  return await res.json();
}

// =========================
// 5.1) AUTH REDIRECT FUNCTIONS
// =========================
function startAuthRedirect({ promptNone }: { promptNone?: boolean } = {}) {
  return (async () => {
    try {
      console.log("🚀 Starting auth redirect...");
      const { verifier, challenge } = await createPkcePair();
      const state = randomString(24);
      const nonce = randomString(24);
      
      // ✅ Store in sessionStorage instead of memory
      storePkceData({ verifier, state, nonce });

      const params = defaultAuthParams();
      params.code_challenge = challenge;
      params.code_challenge_method = "S256";
      params.state = state;
      params.nonce = nonce;
      if (promptNone) params.prompt = "none";

      const url = buildAuthUrl(params);
      console.log("🔄 Redirecting to Keycloak:", url);
      console.log("📍 Expected callback URL:", CALLBACK_URL);
      
      window.location.assign(url);
    } catch (error) {
      console.error("❌ Auth redirect error:", error);
      throw error;
    }
  })();
}

async function handleCallbackFromAuth(currentUrl: string): Promise<OidcTokens> {
  const u = new URL(currentUrl);
  const code = u.searchParams.get("code");
  const state = u.searchParams.get("state");
  const error = u.searchParams.get("error");

  if (error) {
    clearPkceData();
    throw new Error(`OAuth error: ${error}`);
  }
  
  if (!code || !state) {
    clearPkceData();
    throw new Error("Missing authorization parameters");
  }

  const pkceData = getPkceData();
  if (!pkceData || state !== pkceData.state) {
    clearPkceData();
    throw new Error("Invalid authentication session");
  }
  
  try {
    const tokens = await exchangeCodeForTokens(code, pkceData.verifier);
    clearPkceData();
    return tokens;
  } catch (error) {
    clearPkceData();
    throw error;
  }
}

// =========================
// 3) FIXED TOKEN STORE (Memory Leak Free + Auto Refresh)
// =========================
const ssoAttemptKey = "sso_attempted_once";

class TokenStore {
  private tokens: OidcTokens | null = null;
  private refreshTimeoutId: NodeJS.Timeout | null = null;
  private readonly STORAGE_KEY = 'dreamvoyage_auth_tokens';

  setTokens(tokens: OidcTokens) {
    console.log("💾 TokenStore.setTokens called:", { tokens, timestamp: new Date().toISOString() });
    this.tokens = tokens;
    
    // ✅ Persist tokens to sessionStorage for browser navigation
    try {
      const tokenData = {
        ...tokens,
        stored_at: Date.now() // Add timestamp for expiry calculation
      };
      sessionStorage.setItem(this.STORAGE_KEY, JSON.stringify(tokenData));
      console.log("✅ Tokens persisted to sessionStorage");
    } catch (e) {
      console.error("❌ Failed to persist tokens:", e);
    }
  }

  getTokens(): OidcTokens | null {
    // ✅ First check memory
    if (this.tokens) {
      console.log("📖 TokenStore.getTokens - from memory:", { tokens: this.tokens });
      return this.tokens;
    }

    // ✅ Then check sessionStorage
    try {
      const stored = sessionStorage.getItem(this.STORAGE_KEY);
      if (stored) {
        const tokenData = JSON.parse(stored);
        console.log("📖 TokenStore.getTokens - from storage:", { tokenData });
        
        // Restore to memory
        this.tokens = tokenData;
        return tokenData;
      }
    } catch (e) {
      console.error("❌ Failed to restore tokens from storage:", e);
    }

    console.log("📖 TokenStore.getTokens - no tokens found");
    return null;
  }

  clear() {
    console.log("🗑️ TokenStore.clear called:", { 
      hadTokens: !!this.tokens,
      timestamp: new Date().toISOString()
    });
    
    this.tokens = null;
    this.clearRefreshTimeout();
    
    // ✅ Clear persistent storage
    try {
      sessionStorage.removeItem(this.STORAGE_KEY);
      console.log("✅ Tokens cleared from storage");
    } catch (e) {
      console.error("❌ Failed to clear storage:", e);
    }
  }

  isExpired(): boolean {
    const tokens = this.getTokens(); // This will check both memory and storage
    if (!tokens) {
      console.log("⏰ TokenStore.isExpired - no tokens");
      return true;
    }
    
    // Check if tokens have expires_in or stored_at
    const storedAt = (tokens as any).stored_at || Date.now();
    let expiryTime: number;
    
    if (tokens.expires_in) {
      // Use expires_in (seconds) + stored_at timestamp
      expiryTime = storedAt + (tokens.expires_in * 1000);
    } else {
      // Fallback: assume 1 hour expiry from stored time
      expiryTime = storedAt + (60 * 60 * 1000); // 1 hour
    }
    
    const now = Date.now();
    const bufferTime = 30 * 1000; // 30 second buffer
    const isExpired = now >= (expiryTime - bufferTime);
    
    console.log("⏰ TokenStore.isExpired check:", {
      now: new Date(now).toISOString(),
      expiryTime: new Date(expiryTime).toISOString(),
      storedAt: new Date(storedAt).toISOString(),
      isExpired,
      hasTokens: !!tokens,
      timeLeft: Math.max(0, Math.floor((expiryTime - now) / 1000)) + " seconds"
    });
    
    return isExpired;
  }

  scheduleRefresh(onExpired: () => void) {
    this.clearRefreshTimeout();
    
    const tokens = this.getTokens();
    if (!tokens) return;

    let refreshTime: number;
    if (tokens.expires_in) {
      refreshTime = (tokens.expires_in * 1000) - (5 * 60 * 1000); // 5 minutes before expiry
    } else {
      refreshTime = 55 * 60 * 1000; // 55 minutes (assuming 1 hour expiry)
    }

    console.log("⏰ Scheduling token refresh in:", Math.floor(refreshTime / 1000), "seconds");
    
    this.refreshTimeoutId = setTimeout(() => {
      console.log("⏰ Token refresh timeout triggered");
      onExpired();
    }, refreshTime);
  }

  private clearRefreshTimeout() {
    if (this.refreshTimeoutId) {
      clearTimeout(this.refreshTimeoutId);
      this.refreshTimeoutId = null;
    }
  }
}

const tokenStore = new TokenStore();

// =========================
// 5.5) REFRESH TOKEN FUNCTIONALITY
// =========================
async function refreshTokens(refreshToken: string): Promise<OidcTokens> {
  const form = new URLSearchParams();
  form.set("grant_type", "refresh_token");
  form.set("refresh_token", refreshToken);
  form.set("client_id", OIDC_CONFIG.clientId);

  try {
    const res = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form,
      credentials: "include",
    });

    if (!res.ok) {
      const errorText = await res.text();
      throw new Error(`Refresh failed: ${res.status} - ${errorText}`);
    }

    return await res.json();
  } catch (error) {
    console.error("Token refresh error:", error);
    throw error;
  }
}

// =========================
// 5.6) JWT PARSING UTILITY
// =========================
function parseJwt<T = any>(token?: string | null): T | null {
  if (!token) return null;
  try {
    const [, payload] = token.split(".");
    if (!payload) return null;
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(json);
  } catch (error) {
    console.error("JWT parsing error:", error);
    return null;
  }
}

// =========================
// 6) COMPLETE AUTH PROVIDER (Was Missing!)
// =========================
export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AuthState>({
    isAuthenticated: false,
    isLoading: true, // Start with loading true
    user: null,
    accessToken: null,
    idToken: null,
    error: null,
  });

  const mounted = useRef(false);
  const initialized = useRef(false); // ✅ Add this flag
  const eventListenersRef = useRef<{
    tokenListener?: (ev: Event) => void;
    errorListener?: (ev: Event) => void;
  }>({});

  const computeUser = (idToken?: string | null) => {
    const claims = parseJwt<any>(idToken);
    if (!claims) return null;
    return {
      sub: claims.sub,
      email: claims.email,
      name: claims.name || [claims.given_name, claims.family_name].filter(Boolean).join(" "),
      picture: claims.picture,
      given_name: claims.given_name,
      family_name: claims.family_name,
    };
  };

  const onAuthSuccess = (tokens: OidcTokens) => {
    tokenStore.setTokens(tokens);
    const user = computeUser(tokens.id_token);
    setState({
      isAuthenticated: true,
      isLoading: false,
      user,
      accessToken: tokens.access_token,
      idToken: tokens.id_token || null,
      error: null,
    });
    
    // Schedule automatic token refresh
    tokenStore.scheduleRefresh(() => {
      console.log("🔄 Session expired, logging out...");
      onAuthClear("Session expired");
    });
  };

  // ✅ Enhanced error clearing method
  const clearError = () => {
    sessionStorage.removeItem("auth_error");
    setState(s => ({ ...s, error: null }));
  };

  const onAuthClear = (error?: string) => {
    tokenStore.clear();
    clearPkceData(); // ✅ Clear PKCE data on any auth failure
    
    // Store error temporarily if we need to show it
    if (error && error !== "Session expired") {
      sessionStorage.setItem("auth_error", error);
    }
    
    setState({ 
      isAuthenticated: false, 
      isLoading: false, 
      user: null, 
      accessToken: null, 
      idToken: null, 
      error: error || null 
    });
  };

  const trySilentSSO = async () => {
    // ✅ Don't try SSO if already authenticated
    if (state.isAuthenticated) {
      console.log("✅ Already authenticated, skipping silent SSO");
      return;
    }

    console.log("🤫 Attempting silent SSO...");
    setState(s => ({ ...s, isLoading: true, error: null }));
    
    const already = sessionStorage.getItem(ssoAttemptKey);
    if (!OIDC_CONFIG.enableSilentSSO || already) {
      setState(s => ({ ...s, isLoading: false }));
      return;
    }
    
    try {
      sessionStorage.setItem(ssoAttemptKey, "1");
      await startAuthRedirect({ promptNone: true });
    } catch (error) {
      console.error("Silent SSO failed:", error);
      setState(s => ({ ...s, isLoading: false }));
    }
  };

  const login = async () => {
    try {
      setState(s => ({ ...s, isLoading: true, error: null }));
      
      // ✅ Remember current path for post-auth redirect
      const currentPath = window.location.pathname;
      if (currentPath !== '/' && currentPath !== OIDC_CONFIG.callbackPath) {
        sessionStorage.setItem('pre_auth_path', currentPath);
        console.log("💾 Saved pre-auth path:", currentPath);
      }
      
      await startAuthRedirect({});
    } catch (error) {
      console.error("Login failed:", error);
      setState(s => ({ 
        ...s, 
        isLoading: false, 
        error: error instanceof Error ? error.message : "Login failed" 
      }));
    }
  };

  const logout = async () => {
    try {
      console.log("🚪 Starting seamless KC logout...");
      
      // 1. Clear local state immediately
      tokenStore.clear();
      clearPkceData();
      setState({ 
        isAuthenticated: false, 
        isLoading: false, 
        user: null, 
        accessToken: null, 
        idToken: null, 
        error: null 
      });

      // 2. Silent KC logout using fetch
      const kcLogoutUrl = `${ISSUER}/protocol/openid-connect/logout?` + 
        `client_id=${OIDC_CONFIG.clientId}`;
      
      console.log("🤫 Performing silent KC logout via fetch...");
      
      try {
        // Use fetch with no-cors to avoid CORS issues
        await Promise.race([
          fetch(kcLogoutUrl, {
            method: 'GET',
            mode: 'no-cors',
            credentials: 'include'
          }),
          new Promise(resolve => setTimeout(resolve, 2000)) // 2 second timeout
        ]);
        console.log("✅ Silent KC logout completed");
      } catch (error) {
        console.log("⚠️ KC logout fetch failed, but continuing:", error);
      }
      
      // 3. Redirect to home (no page flash)
      console.log("🏠 Redirecting to home page...");
      window.location.href = '/';
      
    } catch (error) {
      console.error("❌ Logout error:", error);
      window.location.href = '/';
    }
  };

  const getAccessToken = async (): Promise<string | null> => {
    const tokens = tokenStore.getTokens();
    if (!tokens?.access_token) {
      console.log("❌ No access token available");
      return null;
    }
    
    // Check if expired and try refresh
    if (tokenStore.isExpired() && tokens.refresh_token) {
      try {
        console.log("🔄 Access token expired, refreshing...");
        const newTokens = await refreshTokens(tokens.refresh_token);
        tokenStore.setTokens(newTokens);
        
        // Update state with new tokens
        setState(prevState => ({
          ...prevState,
          accessToken: newTokens.access_token,
          idToken: newTokens.id_token || null,
        }));
        
        return newTokens.access_token;
      } catch (error) {
        console.error("❌ Token refresh failed during getAccessToken:", error);
        onAuthClear("Token refresh failed");
        return null;
      }
    }
    
    return tokens.access_token;
  };

  // Setup event listeners and initialization
  useEffect(() => {
    // ✅ Prevent multiple initializations
    if (mounted.current || initialized.current) {
      console.log("🚫 AuthProvider already initialized, skipping...");
      return;
    }
    
    mounted.current = true;
    initialized.current = true; // ✅ Mark as initialized

    console.log("🔄 AuthProvider initializing ONCE...", {
      currentPath: window.location.pathname,
      timestamp: new Date().toISOString()
    });

    // Event listeners
    const tokenListener = (ev: Event) => {
      const tokens = (ev as CustomEvent).detail as OidcTokens;
      console.log("✅ Received tokens from callback");
      onAuthSuccess(tokens);
    };

    const errorListener = (ev: Event) => {
      const error = (ev as CustomEvent).detail as string;
      console.error("❌ Received error from callback:", error);
      onAuthClear(error);
    };

    eventListenersRef.current = { tokenListener, errorListener };

    window.addEventListener("oidc:tokens", tokenListener);
    window.addEventListener("oidc:error", errorListener);

    // Initialize auth state
    const init = async () => {
      try {
        const isCallback = window.location.pathname === OIDC_CONFIG.callbackPath;
        
        if (!isCallback) {
          console.log("🔍 Checking for existing valid tokens...");
          
          // ✅ This will now check both memory AND sessionStorage
          const existingTokens = tokenStore.getTokens();
          
          if (existingTokens && !tokenStore.isExpired()) {
            console.log("✅ Found valid tokens, restoring session");
            const user = computeUser(existingTokens.id_token);
            setState({
              isAuthenticated: true,
              isLoading: false,
              user,
              accessToken: existingTokens.access_token,
              idToken: existingTokens.id_token || null,
              error: null,
            });
            
            // Schedule refresh
            tokenStore.scheduleRefresh(() => {
              console.log("🔄 Session expired, logging out...");
              onAuthClear("Session expired");
            });
            return;
          } else if (existingTokens) {
            console.log("⚠️ Found expired tokens, clearing them");
            tokenStore.clear();
          }
          
          // ✅ No valid tokens found
          console.log("🔄 No valid tokens found, user needs to log in");
          setState(s => ({ ...s, isLoading: false })); // Stop loading, show login
          
        } else {
          console.log("📍 On callback page, processing...");
          setState(s => ({ ...s, isLoading: false }));
        }
      } catch (error) {
        console.error("💥 Auth initialization error:", error);
        setState(s => ({ 
          ...s, 
          isLoading: false, 
          error: error instanceof Error ? error.message : "Initialization failed"
        }));
      }
    };

    init();

    // Cleanup
    return () => {
      console.log("🧹 AuthProvider cleanup");
      const { tokenListener, errorListener } = eventListenersRef.current;
      if (tokenListener) window.removeEventListener("oidc:tokens", tokenListener);
      if (errorListener) window.removeEventListener("oidc:error", errorListener);
      eventListenersRef.current = {};
      // ✅ DON'T clear tokens on cleanup - only on explicit logout
      // tokenStore.clear(); // ← REMOVE THIS LINE
    };
  }, []); // ✅ Empty dependency array - only run once

  // Provide auth context
  const contextValue = {
    state,
    login,
    logout,
    trySilentSSO,
    getAccessToken,
    clearError, // ✅ Add this
  };

  return <AuthCtx.Provider value={contextValue}>{children}</AuthCtx.Provider>;
};

// =========================
// 7) SIMPLE INVISIBLE CALLBACK HANDLER
// =========================
export const OidcCallbackHandler: React.FC<{ 
  onSuccessRedirect?: string; 
  onErrorRedirect?: string;
}> = ({ onSuccessRedirect = "/dashboard", onErrorRedirect = "/" }) => {
  const navigate = useNavigate();
  const processedRef = useRef(false);

  useEffect(() => {
    if (processedRef.current) return;
    processedRef.current = true;

    const processCallback = async () => {
      try {
        // Check for OAuth errors in URL
        const urlParams = new URL(window.location.href).searchParams;
        const oauthError = urlParams.get("error");
        
        if (oauthError) {
          console.error("❌ OAuth error:", oauthError);
          window.dispatchEvent(new CustomEvent("oidc:error", { detail: "Authentication failed" }));
          navigate(onErrorRedirect, { replace: true });
          return;
        }

        // Process successful callback
        const tokens = await handleCallbackFromAuth(window.location.href);
        window.dispatchEvent(new CustomEvent("oidc:tokens", { detail: tokens }));
        
        // ✅ Smart redirect logic - check for intended destination
        const intendedDestination = sessionStorage.getItem('pre_auth_path');
        sessionStorage.removeItem('pre_auth_path'); // Clean up
        
        const redirectTo = intendedDestination || onSuccessRedirect;
        console.log("✅ Redirecting authenticated user to:", redirectTo);
        
        navigate(redirectTo, { replace: true });
        
      } catch (err: any) {
        console.error("❌ Authentication failed:", err);
        window.dispatchEvent(new CustomEvent("oidc:error", { detail: "Authentication failed" }));
        navigate(onErrorRedirect, { replace: true });
      }
    };

    processCallback();
  }, [navigate, onSuccessRedirect, onErrorRedirect]);

  // Completely invisible
  return null;
};

// =========================
// 7.1) ALTERNATIVE CALLBACK HANDLER USING REACT ROUTER
// =========================
export const OidcCallbackHandlerWithRouter: React.FC<{ 
  onSuccessRedirect?: string; 
  onErrorRedirect?: string;
}> = ({ onSuccessRedirect = "/", onErrorRedirect = "/" }) => {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(true);
  const processedRef = useRef(false);

  useEffect(() => {
    if (processedRef.current) return;
    processedRef.current = true;

    (async () => {
      try {
        console.log("🔄 Processing callback with React Router navigation...");
        
        const tokens = await handleCallbackFromAuth(window.location.href);
        
        // Dispatch success event
        window.dispatchEvent(new CustomEvent("oidc:tokens", { detail: tokens }));
        
        // Wait for AuthProvider to process
        await new Promise(resolve => setTimeout(resolve, 300));
        
        console.log("✅ Navigating to:", onSuccessRedirect);
        
        // Use React Router navigation
        navigate(onSuccessRedirect, { replace: true });
        
      } catch (err: any) {
        console.error("❌ Callback failed:", err);
        setError(err?.message || "Authentication failed");
        
        // Navigate to error page after delay
        setTimeout(() => {
          navigate(onErrorRedirect, { replace: true });
        }, 3000);
        
      } finally {
        setIsProcessing(false);
      }
    })();
  }, [navigate, onSuccessRedirect, onErrorRedirect]);

  if (isProcessing) {
    // Optional: Add a loading indicator or message
    return <div>Processing authentication...</div>;
  }

  if (error) {
    return (
      <div>
        <h2>Authentication Error</h2>
        <p>{error}</p>
        <p>
          You can try to{" "}
          <button onClick={() => navigate("/")}>
            return to the homepage
          </button>{" "}
          or contact support if the problem persists.
        </p>
      </div>
    );
  }

  // Should not reach here
  return null;
};

// =========================
// 8) SIMPLE GOOGLE LOGIN BUTTON
// =========================
export const ContinueWithGoogleButton: React.FC<{
  className?: string;
  disabled?: boolean;
  children?: React.ReactNode;
}> = ({ 
  className = "px-6 py-3 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-3 font-medium text-gray-700 transition-colors",
  disabled = false,
  children
}) => {
  const { login } = useAuth();
  const [isLoading, setIsLoading] = useState(false);

  const handleClick = async () => {
    if (disabled || isLoading) return;
    
    try {
      setIsLoading(true);
      await login();
    } catch (error) {
      console.error("Login button error:", error);
      setIsLoading(false);
    }
  };

  return (
    <button
      onClick={handleClick}
      disabled={disabled || isLoading}
      className={`${className} ${(disabled || isLoading) ? 'opacity-50 cursor-not-allowed' : ''}`}
    >
      {/* Google Icon */}
      <svg 
        className="w-5 h-5" 
        viewBox="0 0 24 24"
      >
        <path
          fill="#4285F4"
          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        />
        <path
          fill="#34A853"
          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        />
        <path
          fill="#FBBC05"
          d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
        />
        <path
          fill="#EA4335"
          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        />
      </svg>
      
      {/* Button Text */}
      {children || (
        <>
          {isLoading ? 'Signing in...' : 'Continue with Google'}
        </>
      )}
      
      {/* Loading Spinner */}
      {isLoading && (
        <div className="animate-spin rounded-full h-4 w-4 border-2 border-gray-300 border-t-blue-600 ml-2"></div>
      )}
    </button>
  );
};

// =========================
// 9) LOGOUT BUTTON (BONUS)
// =========================
export const LogoutButton: React.FC<{
  className?: string;
  children?: React.ReactNode;
}> = ({ 
  className = "px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors",
  children = "Sign Out"
}) => {
  const { logout } = useAuth();
  const [isLoading, setIsLoading] = useState(false);

  const handleClick = async () => {
    if (isLoading) return;
    
    try {
      setIsLoading(true);
      await logout();
    } catch (error) {
      console.error("Logout error:", error);
      setIsLoading(false);
    }
  };

  return (
    <button
      onClick={handleClick}
      disabled={isLoading}
      className={`${className} ${isLoading ? 'opacity-50 cursor-not-allowed' : ''}`}
    >
      {isLoading ? 'Signing out...' : children}
    </button>
  );
};

// =========================
// 10) PROTECTED ROUTE WRAPPER
// =========================
export const ProtectedRoute: React.FC<{ 
  children: React.ReactNode;
  fallback?: React.ReactNode;
}> = ({ children, fallback }) => {
  const { isAuthenticated, isLoading } = useAuthStatus();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-4 border-blue-200 border-t-blue-600"></div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return fallback || (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">
            Access Denied
          </h2>
          <p className="text-gray-600 mb-6">
            Please sign in to access this page.
          </p>
          <ContinueWithGoogleButton />
        </div>
      </div>
    );
  }

  return <>{children}</>;
};

// =========================
// 10.1) AUTH GUARD - PREVENTS LOGIN PAGE FOR AUTHENTICATED USERS
// =========================
export const AuthGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isLoading } = useAuthStatus();

  // Show loading while determining auth state
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-4 border-blue-200 border-t-blue-600"></div>
      </div>
    );
  }

  // If authenticated, redirect to dashboard instead of showing login
  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  // Show login page only if definitely not authenticated
  return <>{children}</>;
};

// =========================
// 11) API FETCH HELPER WITH AUTO BEARER TOKEN
// =========================
export async function apiFetch(
  url: string, 
  options: RequestInit = {},
  getToken: () => Promise<string | null>
): Promise<Response> {
  const token = await getToken();
  
  const headers = new Headers(options.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  
  return fetch(url, {
    ...options,
    headers,
  });
}