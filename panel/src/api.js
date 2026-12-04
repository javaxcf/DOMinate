const USER_KEY = 'dominate_user';

function getBaseUrl() {
  return import.meta.env.VITE_API_BASE || '';
}

export function setUser(user) {
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function getUser() {
  try { return JSON.parse(localStorage.getItem(USER_KEY)); } catch { return null; }
}

export function clearAuth() {
  localStorage.removeItem(USER_KEY);
}

export function hasToken() {
  return !!getUser();
}

async function request(path, options = {}) {
  const url = `${getBaseUrl()}${path}`;

  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (res.status === 401 || res.status === 403) {
    clearAuth();
    window.location.href = '/login';
    throw new Error('Unauthorized');
  }

  if (!res.ok) {
    const data = await res.json().catch((e) => {
      console.error('Failed to parse error response:', e);
      return { _parseError: true };
    });
    throw new Error(data.detail || `API error ${res.status}`);
  }

  if (res.status === 204) return null;

  const contentType = res.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    return res.json();
  }
  return res.text();
}

// --- Auth ---

export async function login(username, password) {
  const res = await fetch(`${getBaseUrl()}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
    credentials: 'include',
  });

  if (!res.ok) {
    const data = await res.json().catch((e) => {
      console.error('Failed to parse login error response:', e);
      return { _parseError: true };
    });
    throw new Error(data.detail || 'Login failed');
  }

  const data = await res.json();
  setUser({ username: data.username, must_change_password: data.must_change_password });
  return data;
}

export async function logout() {
  await fetch(`${getBaseUrl()}/api/v1/auth/logout`, {
    method: 'POST',
    credentials: 'include',
  }).catch(() => {});
  clearAuth();
}

export async function changePassword(currentPassword, newPassword) {
  const result = await request('/api/v1/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
  });
  const user = getUser();
  if (user) {
    user.must_change_password = false;
    setUser(user);
  }
  return result;
}

export function getMe() {
  return request('/api/v1/auth/me');
}

// --- Sessions ---

export function getSessions() {
  return request('/api/v1/sessions');
}

export function getSession(id) {
  return request(`/api/v1/sessions/${id}`);
}

export function killSession(id) {
  return request(`/api/v1/sessions/${id}`, { method: 'DELETE' });
}

export function removeSession(id) {
  return request(`/api/v1/sessions/${id}/remove`, { method: 'DELETE' });
}

export function bulkRemoveSessions(sessionIds) {
  return request('/api/v1/sessions/bulk-remove', {
    method: 'POST',
    body: JSON.stringify({ session_ids: sessionIds }),
  });
}

// --- Tasks ---

export function sendTask(sessionId, moduleName, args = {}) {
  return request(`/api/v1/sessions/${sessionId}/tasks`, {
    method: 'POST',
    body: JSON.stringify({ module_name: moduleName, args }),
  });
}

export function getTasks(sessionId) {
  return request(`/api/v1/sessions/${sessionId}/tasks`);
}

export function stopTask(sessionId, taskId) {
  return request(`/api/v1/sessions/${sessionId}/tasks/${taskId}/stop`, {
    method: 'POST',
  });
}

// --- Modules ---

export function getModules() {
  return request('/api/v1/modules');
}

export function getModuleSource(category, name) {
  return request(`/api/v1/modules/${category}/${name}`);
}

export function createModule(data) {
  return request('/api/v1/modules', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export function deleteModule(category, name) {
  return request(`/api/v1/modules/${category}/${name}`, { method: 'DELETE' });
}

// --- Loot ---

export function getLoot(params = {}) {
  const query = new URLSearchParams();
  if (params.limit) query.set('limit', params.limit);
  if (params.offset) query.set('offset', params.offset);
  const qs = query.toString();
  return request(`/api/v1/loot${qs ? `?${qs}` : ''}`);
}

export function searchLoot(params = {}) {
  const query = new URLSearchParams();
  if (params.category) query.set('category', params.category);
  if (params.session_id) query.set('session_id', params.session_id);
  const qs = query.toString();
  return request(`/api/v1/loot/search${qs ? `?${qs}` : ''}`);
}

export function getSessionLoot(sessionId) {
  return request(`/api/v1/loot/${sessionId}`);
}

export function clearLoot(category) {
  const qs = category ? `?category=${encodeURIComponent(category)}` : '';
  return request(`/api/v1/loot${qs}`, { method: 'DELETE' });
}

export function bulkDeleteLoot(ids) {
  return request('/api/v1/loot/bulk-delete', {
    method: 'POST',
    body: JSON.stringify({ ids }),
  });
}

// --- Hooklets ---

export function getHooklets(params = {}) {
  const query = new URLSearchParams();
  if (params.status) query.set('status', params.status);
  const qs = query.toString();
  return request(`/api/v1/hooklets${qs ? `?${qs}` : ''}`);
}

export function getHooklet(id) {
  return request(`/api/v1/hooklets/${id}`);
}

export function createHooklet(data) {
  return request('/api/v1/hooklets', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export function updateHooklet(id, data) {
  return request(`/api/v1/hooklets/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

export function buildHooklet(id) {
  return request(`/api/v1/hooklets/${id}/build`, { method: 'POST' });
}

export function deleteHooklet(id) {
  return request(`/api/v1/hooklets/${id}`, { method: 'DELETE' });
}

export function getAvailableModules() {
  return request('/api/v1/hooklets/modules/available');
}

export function getHookletPayloadUrl(id) {
  return `${getBaseUrl()}/api/v1/hooklets/${id}/payload`;
}

// --- Hooklet Deploy/Undeploy ---

export function deployHooklet(id) {
  return request(`/api/v1/hooklets/${id}/deploy`, { method: 'POST' });
}

export function undeployHooklet(id) {
  return request(`/api/v1/hooklets/${id}/undeploy`, { method: 'POST' });
}

export function importHookletYaml(yamlPath) {
  return request(`/api/v1/hooklets/import-yaml?yaml_path=${encodeURIComponent(yamlPath)}`, { method: 'POST' });
}

export function getHookletTemplates() {
  return request('/api/v1/hooklets/templates');
}

// --- Export ---

export async function downloadExport(endpoint, format = 'json') {
  const url = `${getBaseUrl()}${endpoint}?format=${format}`;

  const res = await fetch(url, { credentials: 'include' });

  if (res.status === 401 || res.status === 403) {
    clearAuth();
    window.location.href = '/login';
    throw new Error('Unauthorized');
  }
  if (!res.ok) throw new Error(`Export failed: ${res.status}`);

  const blob = await res.blob();
  const filename = res.headers.get('content-disposition')?.match(/filename=(.+)/)?.[1]
    || `export.${format}`;
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(objectUrl);
}
