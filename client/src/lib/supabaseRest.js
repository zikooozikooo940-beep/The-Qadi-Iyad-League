const projectUrl = (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '';
const SESSION_KEY = 'qadiSupabaseSession';

export const supabaseConfigured = Boolean(projectUrl && publishableKey);

function savedSession() {
  try { return JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null'); }
  catch { return null; }
}

function saveSession(session) {
  if (session) sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  else sessionStorage.removeItem(SESSION_KEY);
}

export function consumeAuthRedirect() {
  const hash = window.location.hash;
  if (!hash.includes('access_token=')) return false;
  const params = new URLSearchParams(hash.slice(1));
  const access_token = params.get('access_token');
  const refresh_token = params.get('refresh_token');
  if (access_token && refresh_token) {
    const expires_in = Number(params.get('expires_in') || 3600);
    saveSession({ access_token, refresh_token, expires_in, expires_at: Math.floor(Date.now() / 1000) + expires_in });
  }
  const isRecovery = params.get('type') === 'recovery';
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
  return isRecovery;
}

export async function requestPasswordRecovery(email) {
  if (!supabaseConfigured) throw new Error('خدمة Supabase غير مهيأة.');
  const redirectTo = `${window.location.origin}${window.location.pathname}`;
  const response = await fetch(`${projectUrl}/auth/v1/recover?redirect_to=${encodeURIComponent(redirectTo)}`, {
    method: 'POST', headers: { apikey: publishableKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: email.trim() })
  });
  await responseData(response);
}

export async function updatePassword(password) {
  const token = await tokenForRequest();
  if (token === publishableKey) throw new Error('رابط الاستعادة غير صالح أو انتهت صلاحيته. اطلب رابطاً جديداً.');
  const response = await fetch(`${projectUrl}/auth/v1/user`, {
    method: 'PUT', headers: { apikey: publishableKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ password })
  });
  const user = await responseData(response);
  saveSession(null);
  return user;
}

async function responseData(response) {
  const raw = await response.text();
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = raw; }
  if (!response.ok) throw new Error(data?.msg || data?.message || data?.error_description || data?.hint || 'تعذر إكمال الطلب. تحقق من إعدادات Supabase.');
  return data;
}

async function tokenForRequest() {
  if (!supabaseConfigured) throw new Error('أكمل إعداد Supabase أولاً قبل تفعيل هذه الخدمة.');
  const session = savedSession();
  if (!session?.access_token) return publishableKey;
  if ((session.expires_at || 0) > Math.floor(Date.now() / 1000) + 30) return session.access_token;
  if (!session.refresh_token) { saveSession(null); return publishableKey; }

  const response = await fetch(`${projectUrl}/auth/v1/token?grant_type=refresh_token`, {
    method: 'POST', headers: { apikey: publishableKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: session.refresh_token })
  });
  const renewed = await responseData(response);
  saveSession({ ...renewed, expires_at: renewed.expires_at || Math.floor(Date.now() / 1000) + renewed.expires_in });
  return renewed.access_token;
}

export async function signInAdmin(email, password) {
  if (!supabaseConfigured) throw new Error('أضف رابط Supabase ومفتاح النشر إلى إعدادات GitHub Actions أولاً.');
  const response = await fetch(`${projectUrl}/auth/v1/token?grant_type=password`, {
    method: 'POST', headers: { apikey: publishableKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: email.trim(), password })
  });
  const session = await responseData(response);
  saveSession({ ...session, expires_at: session.expires_at || Math.floor(Date.now() / 1000) + session.expires_in });
  const membership = await selectRows('league_admins', `select=user_id&user_id=eq.${session.user.id}`);
  if (!membership.length) {
    await signOutAdmin();
    throw new Error('هذا الحساب غير مضاف إلى قائمة مديري الدوري.');
  }
}

export async function signOutAdmin() {
  const session = savedSession();
  try {
    if (session?.access_token && supabaseConfigured) {
      await fetch(`${projectUrl}/auth/v1/logout`, { method: 'POST', headers: { apikey: publishableKey, Authorization: `Bearer ${session.access_token}` } });
    }
  } finally { saveSession(null); }
}

export async function hasAdminSession() {
  const session = savedSession();
  if (!session?.access_token || !session.user?.id) return false;
  try {
    await tokenForRequest();
    const membership = await selectRows('league_admins', `select=user_id&user_id=eq.${session.user.id}`);
    if (!membership.length) { saveSession(null); return false; }
    return true;
  }
  catch { saveSession(null); return false; }
}

export async function selectRows(table, query = 'select=*') {
  const token = await tokenForRequest();
  const response = await fetch(`${projectUrl}/rest/v1/${table}?${query}`, { headers: { apikey: publishableKey, Authorization: `Bearer ${token}` } });
  return responseData(response);
}

export async function insertRow(table, values) {
  return mutate(table, '', 'POST', values);
}

export async function updateRows(table, filter, values) {
  return mutate(table, filter, 'PATCH', values);
}

export async function deleteRows(table, filter) {
  return mutate(table, filter, 'DELETE');
}

export async function callRpc(name, values) {
  const token = await tokenForRequest();
  const response = await fetch(`${projectUrl}/rest/v1/rpc/${encodeURIComponent(name)}`, {
    method: 'POST',
    headers: { apikey: publishableKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(values)
  });
  return responseData(response);
}

export async function uploadMatchVideo(file, matchId) {
  if (!file || !matchId) throw new Error('اختر المباراة وملف الفيديو أولاً.');
  if (!['video/mp4','video/webm','video/quicktime'].includes(file.type)) throw new Error('صيغة الفيديو المدعومة: MP4 أو WebM أو MOV.');
  if (file.size > 50 * 1024 * 1024) throw new Error('حجم الفيديو الأقصى 50 ميغابايت.');
  const token = await tokenForRequest();
  if (token === publishableKey) throw new Error('سجّل الدخول كمدير لرفع الفيديو.');
  const ext = ({'video/mp4':'mp4','video/webm':'webm','video/quicktime':'mov'})[file.type];
  const path = `${matchId}/${Date.now()}.${ext}`;
  const response = await fetch(`${projectUrl}/storage/v1/object/match-videos/${path}`, {
    method: 'POST',
    headers: { apikey: publishableKey, Authorization: `Bearer ${token}`, 'Content-Type': file.type, 'x-upsert': 'false' },
    body: file
  });
  await responseData(response);
  return `${projectUrl}/storage/v1/object/public/match-videos/${path}`;
}

async function mutate(table, filter, method, values) {
  const token = await tokenForRequest();
  const response = await fetch(`${projectUrl}/rest/v1/${table}${filter ? `?${filter}` : ''}`, {
    method,
    headers: { apikey: publishableKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' },
    ...(values === undefined ? {} : { body: JSON.stringify(values) })
  });
  return responseData(response);
}
