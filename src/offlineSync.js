const DB_NAME = "offline-luispp-v1";
function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("responses")) db.createObjectStore("responses", { keyPath: "key" });
      if (!db.objectStoreNames.contains("queue")) db.createObjectStore("queue", { keyPath: "id", autoIncrement: true });
      if (!db.objectStoreNames.contains("files")) db.createObjectStore("files", { keyPath: "path" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function action(store, mode, run) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = run(tx.objectStore(store));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
    tx.onerror = () => reject(tx.error);
  });
}
const put = (s, v) => action(s, "readwrite", x => x.put(v));
const get = (s, k) => action(s, "readonly", x => x.get(k));
const all = s => action(s, "readonly", x => x.getAll());
const del = (s, k) => action(s, "readwrite", x => x.delete(k));
const nativeFetch = window.fetch.bind(window);
let syncing = false;
let tokenProvider = async () => null;
export function setOfflineTokenProvider(fn) { tokenProvider = fn || tokenProvider; }
const rest = u => u.pathname.startsWith("/rest/v1/") && !u.pathname.includes("/rpc/");
const table = u => (u.pathname.split("/rest/v1/")[1] || "").split("/")[0];
const response = (body, status = 200) => new Response(body == null ? null : typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function statusEvent(extra = {}) {
  Promise.all([all("queue"), all("files")]).then(([q, f]) => window.dispatchEvent(new CustomEvent("offline-sync-state", {
    detail: { online: navigator.onLine, pending: q.length, pendingFiles: f.filter(x => x.pending).length, syncing, ...extra }
  }))).catch(() => {});
}
function rowMatches(row, params) {
  for (const [key, raw] of params.entries()) {
    if (["select", "order", "limit", "offset", "on_conflict"].includes(key) || key.startsWith("or") || key.startsWith("and")) continue;
    const i = raw.indexOf(".");
    if (i < 0) continue;
    const op = raw.slice(0, i), val = raw.slice(i + 1);
    if (op === "eq" && String(row[key] ?? "") !== val) return false;
    if (op === "neq" && String(row[key] ?? "") === val) return false;
    if (op === "is" && val === "null" && row[key] != null) return false;
    if (op === "in") {
      const values = val.replace(/^\(|\)$/g, "").split(",").map(x => x.replace(/^"|"$/g, ""));
      if (!values.includes(String(row[key] ?? ""))) return false;
    }
  }
  return true;
}
async function patchCache(url, method, payload) {
  const t = table(url);
  if (!t) return;
  const entries = await all("responses");
  for (const entry of entries) {
    let u;
    try { u = new URL(entry.key); } catch { continue; }
    if (!u.pathname.endsWith("/rest/v1/" + t)) continue;
    let rows;
    try { rows = JSON.parse(entry.body); } catch { continue; }
    if (Array.isArray(rows)) {
      if (method === "POST") {
        for (const item of (Array.isArray(payload) ? payload : [payload])) {
          if (!item) continue;
          const conflict = url.searchParams.get("on_conflict");
          const keys = conflict ? conflict.split(",") : ["id"];
          const idx = rows.findIndex(r => keys.every(k => item[k] != null && String(r[k]) === String(item[k])));
          if (idx >= 0) rows[idx] = { ...rows[idx], ...item };
          else if (rowMatches(item, u.searchParams)) rows.push(item);
        }
      } else if (method === "PATCH") rows = rows.map(r => rowMatches(r, url.searchParams) ? { ...r, ...(payload || {}) } : r);
      else if (method === "DELETE") rows = rows.filter(r => !rowMatches(r, url.searchParams));
      entry.body = JSON.stringify(rows);
    } else if (rows && typeof rows === "object") {
      if (method === "POST") {
        const item = Array.isArray(payload) ? payload[0] : payload;
        if (item && rowMatches(item, u.searchParams)) rows = { ...rows, ...item };
      } else if (method === "PATCH" && rowMatches(rows, url.searchParams) && rowMatches(rows, u.searchParams)) rows = { ...rows, ...(payload || {}) };
      else if (method === "DELETE" && rowMatches(rows, url.searchParams) && rowMatches(rows, u.searchParams)) rows = null;
      entry.body = JSON.stringify(rows);
    }
    await put("responses", entry);
  }
}
function localRow(url, input) {
  const now = new Date().toISOString(), row = { ...(input || {}) }, t = table(url);
  if (!row.id && t !== "subjects") row.id = crypto.randomUUID();
  if (!row.created_at && t !== "subjects") row.created_at = now;
  if (t === "academic_planner") { if (row.completed == null) row.completed = false; row.notification_config ||= { enabled: false }; }
  if (t === "academic_notices") { if (row.pinned == null) row.pinned = false; row.updated_at ||= now; row.notification_config ||= { enabled: false }; }
  return row;
}
async function queueWrite(req, url) {
  const storageUpload = url.pathname.startsWith("/storage/v1/object/") && req.method === "POST" && !url.pathname.includes("/sign/");
  const storageDelete = url.pathname.startsWith("/storage/v1/object/") && req.method === "DELETE";
  let body = req.method === "DELETE" && !storageDelete ? null : await req.clone().arrayBuffer().catch(() => null);
  let payload = null;
  if (rest(url) && body) {
    try { payload = JSON.parse(new TextDecoder().decode(body)); } catch {}
    if (req.method === "POST") {
      payload = Array.isArray(payload) ? payload.map(x => localRow(url, x)) : localRow(url, payload);
      body = new TextEncoder().encode(JSON.stringify(payload)).buffer;
    }
  }
  const headers = [...req.headers.entries()].filter(([k]) => !["authorization", "content-length", "host"].includes(k.toLowerCase()));
  if (storageUpload) {
    const part = decodeURIComponent(url.pathname.split("/storage/v1/object/")[1] || "").split("/");
    const bucket = part.shift(), path = part.join("/");
    const blob = new Blob([body], { type: req.headers.get("content-type") || "application/octet-stream" });
    await put("files", { path, bucket, blob, name: path.split("/").pop(), type: blob.type, size: blob.size, pending: true, savedAt: Date.now() });
  }
  await put("queue", { url: url.href, method: req.method, headers, body, kind: storageUpload ? "upload" : storageDelete ? "delete-file" : "rest", createdAt: Date.now() });
  if (rest(url)) await patchCache(url, req.method, payload);
  statusEvent();
  if (storageUpload) return response({ Key: decodeURIComponent(url.pathname.split("/storage/v1/object/")[1] || "") });
  if (storageDelete) return response({});
  if (req.method === "POST" && req.headers.get("prefer")?.includes("return=representation")) {
    const rows = Array.isArray(payload) ? payload : [payload];
    return response((req.headers.get("accept") || "").includes("vnd.pgrst.object") ? rows[0] : rows, 201);
  }
  return new Response(null, { status: 204 });
}
async function cachedResponse(url) {
  const item = await get("responses", url.href);
  return item ? new Response(item.body, { status: item.status, headers: item.headers || { "Content-Type": "application/json" } }) : null;
}
export async function offlineFetch(input, init, getToken) {
  if (getToken) tokenProvider = getToken;
  const req = new Request(input, init), url = new URL(req.url);
  const cacheable = req.method === "GET" && rest(url);
  const writable = req.method !== "GET" && (rest(url) || (url.pathname.startsWith("/storage/v1/object/") && !url.pathname.includes("/sign/") && !url.pathname.includes("/list")));
  if (!navigator.onLine) {
    if (cacheable) return (await cachedResponse(url)) || response({ message: "Este conteúdo ainda não foi armazenado neste dispositivo. Abra o aplicativo conectado à internet para preparar o acesso offline." }, 503);
    if (writable) return queueWrite(req, url);
    return response({ message: "Este recurso precisa de conexão com a internet." }, 503);
  }
  try {
    const res = await nativeFetch(req.clone());
    if (cacheable && res.ok) await put("responses", { key: url.href, body: await res.clone().text(), status: res.status, headers: [...res.headers.entries()] });
    if (writable && res.ok && rest(url)) {
      let payload = null;
      try { payload = req.method === "DELETE" ? null : JSON.parse(await req.clone().text()); } catch {}
      if (req.method === "POST") {
        const returned = await res.clone().json().catch(() => null);
        if (returned && (Array.isArray(returned) ? returned.length : true)) payload = returned;
        else if (Array.isArray(payload)) payload = payload.map(x => ({ ...x, ...(table(url) === "subjects" ? {} : { id: x.id || crypto.randomUUID() }) }));
        else if (payload && table(url) !== "subjects") payload = { ...payload, id: payload.id || crypto.randomUUID() };
      }
      await patchCache(url, req.method, payload);
    }
    return res;
  } catch (err) {
    if (cacheable) {
      const cached = await cachedResponse(url);
      if (cached) return cached;
    }
    if (writable) return queueWrite(req, url);
    throw err;
  }
}
export const getOfflineFile = async path => (await get("files", path))?.blob || null;
export async function saveOfflineFile(path, blob, name = "") {
  await put("files", { path, blob, name, type: blob.type, size: blob.size, pending: false, savedAt: Date.now() });
}
export async function getOfflineStatus() {
  const [q, f] = await Promise.all([all("queue"), all("files")]);
  return { online: navigator.onLine, pending: q.length, pendingFiles: f.filter(x => x.pending).length, syncing };
}
export async function syncOfflineQueue() {
  if (!navigator.onLine || syncing) return;
  syncing = true; statusEvent();
  try {
    const queue = (await all("queue")).sort((a, b) => a.id - b.id);
    for (const item of queue) {
      if (!navigator.onLine) break;
      const headers = new Headers(item.headers || []);
      const token = await tokenProvider().catch(() => null);
      if (token) headers.set("Authorization", "Bearer " + token);
      else headers.delete("Authorization");
      const res = await nativeFetch(item.url, { method: item.method, headers, body: ["GET", "HEAD"].includes(item.method) ? undefined : item.body });
      let alreadyApplied = item.kind === "upload" && res.status === 409 || item.kind === "delete-file" && res.status === 404;
      if (!res.ok && !alreadyApplied && item.kind === "rest" && item.method === "POST" && res.status === 409) {
        try {
          const payload = JSON.parse(new TextDecoder().decode(item.body));
          const first = Array.isArray(payload) ? payload[0] : payload;
          if (first?.id) {
            const checkUrl = new URL(item.url);
            const tableName = (checkUrl.pathname.split("/rest/v1/")[1] || "").split("/")[0];
            checkUrl.pathname = checkUrl.pathname.split("/rest/v1/")[0] + "/rest/v1/" + tableName;
            checkUrl.search = "";
            checkUrl.searchParams.set("id", "eq." + first.id);
            checkUrl.searchParams.set("select", "id");
            const check = await nativeFetch(checkUrl.href, { headers });
            const found = check.ok ? await check.json() : [];
            alreadyApplied = Array.isArray(found) && found.length > 0;
          }
        } catch {}
      }
      if (!res.ok && !alreadyApplied) {
        window.dispatchEvent(new CustomEvent("offline-sync-error", { detail: { message: "Uma alteração continua pendente neste dispositivo (HTTP " + res.status + ")." } }));
        break;
      }
      await del("queue", item.id);
      if (item.kind === "upload") {
        const part = decodeURIComponent(new URL(item.url).pathname.split("/storage/v1/object/")[1] || "").split("/");
        part.shift();
        const path = part.join("/");
        const file = await get("files", path);
        if (file) await put("files", { ...file, pending: false, syncedAt: Date.now() });
      }
    }
  } catch (err) {
    window.dispatchEvent(new CustomEvent("offline-sync-error", { detail: { message: err?.message || "Falha temporária ao sincronizar." } }));
  } finally { syncing = false; statusEvent(); }
}
export function startOfflineSync() {
  window.addEventListener("online", () => { statusEvent(); syncOfflineQueue(); });
  window.addEventListener("offline", statusEvent);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") syncOfflineQueue(); });
  statusEvent();
  if (navigator.onLine) syncOfflineQueue();
}
