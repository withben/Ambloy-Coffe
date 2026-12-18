import {
  getSupabaseClient,
  isSupabaseConfigured,
  setRememberPreference,
  setLastEmail,
} from './supabase.js';

const PREVIEW_SESSION_KEY = 'ambloy_preview_session_v1';

let currentUser = null;
let currentProfile = null;
let isPreviewSession = false;

export function getAuthState() {
  return {
    user: currentUser,
    profile: currentProfile,
    isAuthenticated: Boolean(currentUser && currentProfile && currentProfile.active),
    isOwner: currentProfile?.role === 'owner',
    isPreview: isPreviewSession,
  };
}

export async function restoreSession() {
  const sb = await getSupabaseClient();
  if (!sb) {
    try {
      const saved = window.sessionStorage.getItem(PREVIEW_SESSION_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        currentUser = { id: parsed.id, email: parsed.email };
        currentProfile = parsed;
        isPreviewSession = true;
        return getAuthState();
      }
    } catch {
      // Abaikan jika sessionStorage gagal
    }
    clearAuthState();
    return getAuthState();
  }

  const { data: sessionData, error: sessionErr } = await sb.auth.getSession();
  if (sessionErr || !sessionData?.session?.user) {
    clearAuthState();
    return getAuthState();
  }

  const user = sessionData.session.user;
  const { data: profile, error: profErr } = await sb
    .from('profiles')
    .select('id, name, role, active')
    .eq('id', user.id)
    .single();

  if (profErr && profErr.code !== 'PGRST116') {
    // Gagal karena jaringan atau server, bukan karena akun ditolak.
    // Sesi tetap disimpan supaya kasir tidak perlu login ulang saat sinyal pulih.
    clearAuthState();
    return getAuthState();
  }

  if (!profile || !profile.active) {
    await sb.auth.signOut();
    clearAuthState();
    return getAuthState();
  }

  currentUser = user;
  currentProfile = profile;
  isPreviewSession = false;
  return getAuthState();
}

export async function signInWithPassword(email, password, { remember = true } = {}) {
  const sb = await getSupabaseClient();
  if (!sb) {
    throw new Error('Supabase belum dikonfigurasi pada js/config.js.');
  }

  // Pilihan harus tersimpan sebelum login agar sesi masuk ke penyimpanan yang benar.
  setRememberPreference(remember);
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message || 'Email atau password salah.');

  const user = data.user;
  const { data: profile, error: profErr } = await sb
    .from('profiles')
    .select('id, name, role, active')
    .eq('id', user.id)
    .single();

  if (profErr || !profile) {
    await sb.auth.signOut();
    throw new Error('Profil pengguna tidak ditemukan di tabel profiles.');
  }

  if (!profile.active) {
    await sb.auth.signOut();
    throw new Error('Akun dinonaktifkan. Hubungi owner Ambloy.');
  }

  setLastEmail(remember ? email : '');
  currentUser = user;
  currentProfile = profile;
  isPreviewSession = false;
  return getAuthState();
}

export function enterPreviewMode(role = 'owner') {
  if (isSupabaseConfigured()) {
    throw new Error('Mode pratinjau tidak tersedia saat Supabase sudah dikonfigurasi.');
  }
  const safeRole = role === 'kasir' ? 'kasir' : 'owner';
  const profile = {
    id: `preview-${safeRole}`,
    name: safeRole === 'owner' ? 'Owner Pratinjau' : 'Kasir Pratinjau',
    email: `${safeRole}@ambloy.local`,
    role: safeRole,
    active: true,
  };
  currentUser = { id: profile.id, email: profile.email };
  currentProfile = profile;
  isPreviewSession = true;
  window.sessionStorage.setItem(PREVIEW_STORAGE_KEY_COMPAT(), JSON.stringify(profile));
  return getAuthState();
}

function PREVIEW_STORAGE_KEY_COMPAT() {
  return PREVIEW_SESSION_KEY;
}

export async function signOut() {
  const sb = await getSupabaseClient();
  if (sb) {
    await sb.auth.signOut();
  }
  window.sessionStorage.removeItem(PREVIEW_SESSION_KEY);
  clearAuthState();
}

function clearAuthState() {
  currentUser = null;
  currentProfile = null;
  isPreviewSession = false;
}
