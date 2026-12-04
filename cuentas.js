// Cuentas de los clippers, sesiones y registro de sus clips.
// Todo se guarda en DATA (en Railway: un volumen, para que no se borre al actualizar).
const fs = require('fs'), path = require('path'), crypto = require('crypto');

const DATA = process.env.RAILWAY_VOLUME_MOUNT_PATH || process.env.DATA_DIR || path.join(__dirname, 'data');
const FILES = path.join(DATA, 'clips');
fs.mkdirSync(FILES, { recursive: true });
const MAX_GB = +process.env.MAX_GB || 5;   // espacio máximo para los vídeos exportados (se borran los más viejos)

// ---------- secreto para firmar las sesiones ----------
const secretFile = path.join(DATA, 'secreto');
let SECRET = process.env.SESSION_SECRET || '';
if (!SECRET) { try { SECRET = fs.readFileSync(secretFile, 'utf8').trim(); } catch {} }
if (!SECRET) { SECRET = crypto.randomBytes(32).toString('hex'); fs.writeFileSync(secretFile, SECRET); }

// ---------- base de datos: un JSON pequeño, guardado con retardo ----------
const dbFile = path.join(DATA, 'cortex.json');
let db = { users: [], clips: [], sugerencias: [] };
try { db = { users: [], clips: [], sugerencias: [], ...JSON.parse(fs.readFileSync(dbFile, 'utf8')) }; } catch {}
let saveT = null;
function save() {
  clearTimeout(saveT);
  saveT = setTimeout(() => { const tmp = dbFile + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(db)); fs.renameSync(tmp, dbFile); }, 400);
}
process.on('SIGTERM', () => { try { fs.writeFileSync(dbFile, JSON.stringify(db)); } catch {} process.exit(0); });

// ---------- contraseñas ----------
// (scrypt sin bloquear el servidor: mientras se comprueba una contraseña, los demás siguen trabajando)
const hash = (pass, salt) => new Promise((ok, no) => crypto.scrypt(String(pass), salt, 32, (e, k) => e ? no(e) : ok(k.toString('hex'))));
async function findByPass(pass) {
  pass = String(pass || '').trim(); if (!pass) return null;
  const list = db.users.filter(u => u.active !== false);
  const hs = await Promise.all(list.map(u => hash(pass, u.salt)));
  let found = null;
  list.forEach((u, i) => { if (crypto.timingSafeEqual(Buffer.from(hs[i], 'hex'), Buffer.from(u.hash, 'hex')) && !found) found = u; });
  return found;
}
async function addUser(name, pass) {
  name = String(name || '').trim().slice(0, 40); pass = String(pass || '').trim();
  if (name.length < 2) return 'Pon un nombre.';
  if (pass.length < 8) return 'La contraseña tiene que tener al menos 8 caracteres.';
  if (db.users.some(u => u.active !== false && u.name.toLowerCase() === name.toLowerCase())) return 'Ya hay un clipper con ese nombre.';
  if (await findByPass(pass)) return 'Esa contraseña ya la tiene otro clipper: cada uno necesita la suya.';
  const salt = crypto.randomBytes(12).toString('hex'), h = await hash(pass, salt);
  if (db.users.some(u => u.active !== false && u.name.toLowerCase() === name.toLowerCase())) return 'Ya hay un clipper con ese nombre.';
  const old = db.users.find(u => u.name.toLowerCase() === name.toLowerCase());
  if (old) Object.assign(old, { salt, hash: h, active: true, created: Date.now() });
  else db.users.push({ name, salt, hash: h, active: true, created: Date.now() });
  save(); return '';
}
async function setPass(name, pass) {
  const u = userOf(name); if (!u) return 'No existe.';
  pass = String(pass || '').trim(); if (pass.length < 8) return 'La contraseña tiene que tener al menos 8 caracteres.';
  const other = await findByPass(pass); if (other && other !== u) return 'Esa contraseña ya la tiene otro clipper.';
  const salt = crypto.randomBytes(12).toString('hex'), h = await hash(pass, salt);
  u.salt = salt; u.hash = h; u.ver = (u.ver || 0) + 1; save(); return '';
}
function removeUser(name) { const u = userOf(name); if (!u) return; u.active = false; u.ver = (u.ver || 0) + 1; save(); }
const userOf = name => db.users.find(u => u.active !== false && u.name === name) || null;

// ---------- sesiones (cookie firmada) ----------
const b64 = s => Buffer.from(s).toString('base64url'), unb64 = s => Buffer.from(s, 'base64url').toString();
const sign = s => crypto.createHmac('sha256', SECRET).update(s).digest('base64url');
function makeCookie(kind, name, days, ver) {
  const body = [kind, b64(name || ''), Date.now() + days * 864e5, ver || 0].join('.');
  return body + '.' + sign(body);
}
function readCookie(req, cname) {
  const m = String(req.headers.cookie || '').match(new RegExp('(?:^|;\\s*)' + cname + '=([^;]+)')); if (!m) return null;
  const parts = m[1].split('.'); if (parts.length !== 5) return null;
  const body = parts.slice(0, 4).join('.'), sig = parts[4], good = sign(body);
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
  if (+parts[2] < Date.now()) return null;
  return { kind: parts[0], name: unb64(parts[1]), ver: +parts[3] };
}
function sessionUser(req) {
  const c = readCookie(req, 'cx'); if (!c || c.kind !== 'u') return null;
  const u = userOf(c.name); return u && (u.ver || 0) === c.ver ? u : null;
}
// la sesión del panel lleva la «versión» de su contraseña: si la contraseña cambia, las sesiones abiertas dejan de valer
const adminVer = env => parseInt(crypto.createHash('sha256').update(String(env || '') + '|panel').digest('hex').slice(0, 8), 16);
const isAdmin = (req, env) => { if (!env) return false; const c = readCookie(req, 'cxa'); return !!(c && c.kind === 'a' && c.ver === adminVer(env)); };
function cookieHeader(req, cname, value, days) {
  const secure = String(req.headers['x-forwarded-proto'] || '').includes('https') ? '; Secure' : '';
  return `${cname}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.round(days * 86400)}${secure}`;
}

// ---------- clips ----------
function addClip(user, data) {
  // «estado»: cómo va el proyecto mientras se edita (título, formato…); se guarda en la ficha del clip abierto, no como uno nuevo
  if (data.tipo === 'estado') {
    const o = [...db.clips].reverse().find(c => c.user === user.name && c.proyecto === String(data.proyecto || '') && c.tipo === 'abierto');
    if (o) {
      let m = data.meta && typeof data.meta === 'object' ? data.meta : {}; if (JSON.stringify(m).length > 20000) m = { titulo: String(m.titulo || '').slice(0, 300), formato: m.formato, duracion_s: m.duracion_s };
      o.estado = m; o.estadoAt = Date.now();
      if (typeof data.thumb === 'string' && data.thumb.startsWith('data:image/jpeg;base64,') && data.thumb.length < 400000) { fs.writeFileSync(path.join(FILES, o.id + '.jpg'), Buffer.from(data.thumb.split(',')[1], 'base64')); o.thumb = 1; }
      save(); return o;
    }
    data = { ...data, tipo: 'abierto' };
  }
  const id = crypto.randomBytes(9).toString('base64url');
  const c = { id, user: user.name, at: Date.now(), tipo: String(data.tipo || '').slice(0, 20), proyecto: String(data.proyecto || '').slice(0, 40), meta: data.meta && typeof data.meta === 'object' ? data.meta : {}, video: 0, thumb: 0 };
  if (JSON.stringify(c.meta).length > 20000) c.meta = { titulo: String(c.meta.titulo || '').slice(0, 300), formato: c.meta.formato, duracion_s: c.meta.duracion_s };
  if (typeof data.thumb === 'string' && data.thumb.startsWith('data:image/jpeg;base64,') && data.thumb.length < 400000) {
    fs.writeFileSync(path.join(FILES, id + '.jpg'), Buffer.from(data.thumb.split(',')[1], 'base64')); c.thumb = 1;
  }
  db.clips.push(c); save(); return c;
}
const clipOf = id => db.clips.find(c => c.id === id) || null;
function videoPath(id) { return path.join(FILES, id + '.mp4'); }
function videoDone(c, size) { c.video = size; save(); prune(); }
// se borran los vídeos más viejos si se pasa del espacio máximo (la ficha del clip se queda)
function prune() {
  let total = db.clips.reduce((n, c) => n + (c.video || 0), 0); const max = MAX_GB * 1024 ** 3;
  for (const c of db.clips) { if (total <= max) break; if (!c.video) continue; try { fs.rmSync(videoPath(c.id)); } catch {} total -= c.video; c.video = 0; c.borrado = 1; }
  save();
}
function stats() {
  const by = new Map();
  for (const u of db.users) if (u.active !== false) by.set(u.name, { name: u.name, created: u.created, proyectos: new Set(), exportados: 0, ultimo: 0 });
  for (const c of db.clips) { const s = by.get(c.user); if (!s) continue; if (c.proyecto) s.proyectos.add(c.proyecto); if (c.tipo === 'exportado') s.exportados++; s.ultimo = Math.max(s.ultimo, c.at); }
  return [...by.values()].map(s => ({ ...s, proyectos: s.proyectos.size })).sort((a, b) => b.ultimo - a.ultimo || a.name.localeCompare(b.name));
}
// proyectos de un clipper (o de todos): cada clip que ha abierto, con sus exportaciones
function projects(user) {
  const map = new Map();
  for (const c of db.clips) {
    if (user && c.user !== user) continue;
    const k = c.user + '|' + (c.proyecto || c.id);
    let p = map.get(k); if (!p) map.set(k, p = { user: c.user, proyecto: c.proyecto, abierto: c.at, ultimo: c.at, origen: null, fuente: null, estado: null, exports: [] });
    p.ultimo = Math.max(p.ultimo, c.at);
    if (c.tipo === 'abierto') { p.abierto = Math.min(p.abierto, c.at); p.origen = c.meta.enlace || c.meta.archivo || p.origen; p.fuente = { id: c.id, video: !!c.video, borrado: !!c.borrado, thumb: !!c.thumb }; if (c.estado) { p.estado = { titulo: c.estado.titulo || '', formato: c.estado.formato || '', duracion_s: c.estado.duracion_s || 0, titulo_ia: c.estado.titulo_ia || '', at: c.estadoAt }; p.ultimo = Math.max(p.ultimo, c.estadoAt || 0); } }
    if (c.tipo === 'exportado') p.exports.push({ id: c.id, at: c.at, titulo: c.meta.titulo || '', formato: c.meta.formato || '', duracion_s: c.meta.duracion_s || 0, video: !!c.video, borrado: !!c.borrado, thumb: !!c.thumb, plantilla: c.meta.plantilla_titulo || '', titulo_ia: c.meta.titulo_ia || '', subtitulos: !!c.meta.subtitulos });
  }
  return [...map.values()].sort((a, b) => b.ultimo - a.ultimo);
}

// ---------- sugerencias de plantillas que mandan los clippers (las ves en el panel) ----------
function addSuggestion(user, b) {
  const id = crypto.randomBytes(8).toString('base64url');
  const o = { id, user: user.name, at: Date.now(), texto: String(b.texto || '').slice(0, 2000), formato: String(b.formato || '').slice(0, 60), visto: false, img: 0 };
  if (!o.texto.trim() && !b.imagen) return null;
  if (typeof b.imagen === 'string' && b.imagen.startsWith('data:image/jpeg;base64,') && b.imagen.length < 1500000) { fs.writeFileSync(path.join(FILES, 'sug_' + id + '.jpg'), Buffer.from(b.imagen.split(',')[1], 'base64')); o.img = 1; }
  db.sugerencias.unshift(o); if (db.sugerencias.length > 500) db.sugerencias.length = 500; save(); return o;
}
const suggestions = () => db.sugerencias;
function suggestionSet(id, ch) { const o = db.sugerencias.find(x => x.id === id); if (!o) return false; if (ch.borrar) { db.sugerencias = db.sugerencias.filter(x => x !== o); try { fs.rmSync(path.join(FILES, 'sug_' + id + '.jpg')); } catch {} } else o.visto = !!ch.visto; save(); return true; }
const suggestionImg = id => path.join(FILES, 'sug_' + String(id).replace(/[^\w-]/g, '') + '.jpg');

// ---------- contraseña del panel: SOLO la variable ADMIN_PASSWORD (Railway → Variables). Sin ella el panel no abre. ----------
// (no hay ninguna contraseña escrita en el código ni guardada en un archivo: quien tenga el repositorio no tiene nada que probar)
const adminSet = env => !!env;
function adminOk(pass, env) {
  pass = String(pass || '').trim(); if (!pass || !env) return false;
  const h = s => crypto.createHash('sha256').update(String(s)).digest();   // misma longitud siempre: la comparación no delata nada
  return crypto.timingSafeEqual(h(pass), h(env));
}
// ¿los datos están en un sitio que se borra al actualizar? (en Railway, todo lo que no sea un volumen)
const EN_RAILWAY = !!(process.env.RAILWAY_ENVIRONMENT || process.env.RAILWAY_ENVIRONMENT_NAME || process.env.RAILWAY_PROJECT_ID || process.env.RAILWAY_SERVICE_ID);
const sinVolumen = !process.env.RAILWAY_VOLUME_MOUNT_PATH && (EN_RAILWAY || DATA.startsWith('/app'));
// ¿ese proyecto ya tiene su ficha «abierto»? (un «estado» la actualiza; si no la hay, crea una ficha nueva)
const openOf = (user, proyecto) => db.clips.some(c => c.user === user.name && c.proyecto === String(proyecto || '') && c.tipo === 'abierto');

module.exports = { adminVer, addSuggestion, suggestions, suggestionSet, suggestionImg, adminSet, adminOk, sinVolumen, openOf, DATA, FILES, findByPass, addUser, setPass, removeUser, userOf, makeCookie, readCookie, sessionUser, isAdmin, cookieHeader, addClip, clipOf, videoPath, videoDone, stats, projects };
