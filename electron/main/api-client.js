// Calls the local API from the main process. Never throws: returns { ok, status, data | error }.
const { API_BASE } = require('./config');

async function apiRequest(method = 'GET', p, body) {
  if (typeof p !== 'string' || !p.startsWith('/')) return { ok: false, status: 0, error: 'Invalid path' };
  try {
    const res = await fetch(API_BASE + p, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    if (!res.ok) {
      const msg = data && data.message ? [].concat(data.message).join('\n') : text;
      return { ok: false, status: res.status, error: msg || res.statusText };
    }
    return { ok: true, status: res.status, data };
  } catch (err) {
    return { ok: false, status: 0, error: `API unreachable: ${err.message}` };
  }
}

module.exports = { apiRequest };
