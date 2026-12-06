// Monta Cortex a partir de sus piezas (src/) y saca las dos versiones:
//   - public/index.html       la web y la app de clientes (la que sirve server.js en Railway)
//   - app-files/Cortex.html   la del PC y la app personal (la que baja la app al actualizarse)
//   - app-files/cortex_grabador.py
//   - prompts.json            las instrucciones de la IA de la versión web: solo las tiene el servidor
// Uso:  node build.js                 → monta con la hora de ahora como versión
//       BUILD=0 node build.js --comprobar   → monta en memoria con versión 0 y dice si coincide con lo que hay
// Las piezas son texto normal. Las líneas que solo van en una versión van entre «@@solo-web» / «@@solo-pc» y «@@fin».
// La versión web sale protegida: sin las instrucciones de la IA (marcadas con «cxP» en src/js) y con el programa compactado
// (sin comentarios y con los nombres internos cambiados). Hace falta «npm install» una vez (acorn y terser).
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = __dirname, SRC = path.join(ROOT, 'src');

function pieces() {
  const { orden } = JSON.parse(fs.readFileSync(path.join(SRC, 'orden.json'), 'utf8'));
  let full = orden.map(n => fs.readFileSync(path.join(SRC, n), 'utf8')).join('');
  if (full.endsWith('\n')) full = full.slice(0, -1);
  const grab = fs.readFileSync(path.join(SRC, 'grabador', 'cortex_grabador.py'), 'utf8');
  if (grab.includes('</script')) throw new Error('el grabador no puede llevar «</script»');
  const hole = '<script type="text/plain" id="grabPy">@@grabador';
  if (full.split(hole).length !== 2) throw new Error('falta el hueco del grabador');
  const fill = which => full.replace(hole, () => '<script type="text/plain" id="grabPy">' + grab.replace(/\n+$/, ''));
  return { fill, grab };
}

function variant(full, which) {
  const out = []; let mode = null;
  for (const l of full.split('\n')) {
    if (l === '@@solo-web' || l === '@@solo-pc') { if (mode) throw new Error('marca dentro de otra marca'); mode = l; continue; }
    if (l === '@@fin') { if (!mode) throw new Error('@@fin sin marca'); mode = null; continue; }
    if (!mode || mode === '@@solo-' + which) out.push(l);
  }
  if (mode) throw new Error('marca sin @@fin');
  return out.join('\n');
}

function stamp(t, build) {
  const tag = '<meta name="cortex-build" content="0">';
  if (t.split(tag).length !== 2) throw new Error('falta la marca de versión');
  return t.replace(tag, `<meta name="cortex-build" content="${build}">`);
}

/* ---------- las instrucciones de la IA, fuera de la página ----------
   Cada texto marcado con cxP`…` se cambia por cxP("número", dato1, dato2…). Los trozos fijos del texto se guardan en la tabla
   (número → trozos) y solo los tiene el servidor. También se sacan los textos que van dentro de sus ${…} cuando son el valor
   directo (a ? `…` : '…', a || '…', '…' + b): así no queda ninguna frase de las instrucciones en la página. */
function sacarPrompts(js, tabla) {
  const acorn = require('acorn'), walk = require('acorn-walk');
  const ast = acorn.parse(js, { ecmaVersion: 'latest', sourceType: 'script' });
  const T = [];
  walk.full(ast, n => { if (n.type === 'TaggedTemplateExpression' && n.tag.type === 'Identifier' && n.tag.name === 'cxP') T.push(n); });
  T.sort((a, b) => a.start - b.start);
  const guardar = trozos => {
    if (trozos.some(q => q == null)) throw new Error('una instrucción de la IA lleva un escape no válido');
    const id = crypto.createHash('sha256').update(trozos.join('\u0000')).digest('hex').slice(0, 10);
    tabla[id] = trozos; return id;
  };
  const conv = q => 'cxP(' + JSON.stringify(guardar(q.quasis.map(x => x.value.cooked))) + q.expressions.map(e => ', ' + val(e)).join('') + ')';
  const fijo = q => q.quasis.reduce((n, x) => n + (x.value.cooked || '').length, 0);
  function val(e) {
    if (e.type === 'TaggedTemplateExpression' && e.tag.name === 'cxP') return conv(e.quasi);
    if (e.type === 'TemplateLiteral' && fijo(e) >= 16) return conv(e);
    if (e.type === 'Literal' && typeof e.value === 'string' && e.value.length >= 12) return 'cxP(' + JSON.stringify(guardar([e.value])) + ')';
    if (e.type === 'ConditionalExpression') return '(' + src(e.test.start, e.test.end) + ' ? ' + val(e.consequent) + ' : ' + val(e.alternate) + ')';
    if (e.type === 'LogicalExpression') return '(' + val(e.left) + ' ' + e.operator + ' ' + val(e.right) + ')';
    if (e.type === 'BinaryExpression' && e.operator === '+') return '(' + val(e.left) + ' + ' + val(e.right) + ')';
    return '(' + src(e.start, e.end) + ')';
  }
  function src(a, b) {   // el trozo a–b tal cual, cambiando los cxP`…` que haya dentro
    let out = '', pos = a;
    for (const t of T) { if (t.start < pos || t.end > b) continue; out += js.slice(pos, t.start) + conv(t.quasi); pos = t.end; }
    return out + js.slice(pos, b);
  }
  const out = src(0, js.length);
  if (/cxP`/.test(out)) throw new Error('ha quedado una instrucción de la IA sin sacar');
  return out;
}
// el programa de la página (el último <script> sin tipo): es lo único que se protege; las librerías y el grabador van como están
function programa(html) {
  const a = html.lastIndexOf('<script>\n'), b = html.indexOf('</script>', a);
  if (a < 0 || b < 0) throw new Error('no encuentro el programa de la página');
  return { antes: html.slice(0, a + 9), js: html.slice(a + 9, b), despues: html.slice(b) };
}
async function proteger(html) {
  const { minify } = require('terser');
  const p = programa(html), tabla = {};
  const sin = sacarPrompts(p.js, tabla);
  // se compacta sin tocar los nombres de arriba del todo (los usan los botones de la página y las pruebas): solo cambian los de dentro
  const r = await minify(sin, { ecma: 2020, compress: { passes: 1, toplevel: false, keep_fnames: true, keep_classnames: true, unsafe: false, sequences: false, inline: false, reduce_vars: false, collapse_vars: false, evaluate: false },
    mangle: { toplevel: false, keep_fnames: true, keep_classnames: true }, format: { comments: false, inline_script: true, ascii_only: false, semicolons: true } });
  if (!r.code) throw new Error('no se pudo compactar la página');
  const orden = {}; for (const k of Object.keys(tabla).sort()) orden[k] = tabla[k];
  return { html: p.antes + r.code + '\n' + p.despues, prompts: JSON.stringify(orden) + '\n' };
}

(async () => {
  const build = process.env.BUILD != null ? process.env.BUILD : new Date().toISOString().replace(/\D/g, '').slice(0, 12);
  const { fill, grab } = pieces();
  const prot = await proteger(variant(fill('web'), 'web'));
  const web = stamp(prot.html, build), pc = stamp(variant(fill('pc'), 'pc'), build);
  const PROMPTS = path.join(ROOT, 'prompts.json');

  if (process.argv.includes('--comprobar')) {
    const same = (a, p) => { let b = ''; try { b = fs.readFileSync(p, 'utf8'); } catch {} b = b.replace(/<meta name="cortex-build" content="\d+">/, `<meta name="cortex-build" content="${build}">`); return a === b; };
    const okW = same(web, path.join(ROOT, 'public', 'index.html')), okP = same(pc, path.join(ROOT, 'app-files', 'Cortex.html')), okI = same(prot.prompts, PROMPTS);
    console.log('web', okW ? 'igual' : 'DISTINTA', '· pc', okP ? 'igual' : 'DISTINTA', '· instrucciones de la IA', okI ? 'iguales' : 'DISTINTAS');
    process.exit(okW && okP && okI ? 0 : 1);
  }
  fs.mkdirSync(path.join(ROOT, 'app-files'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'public', 'index.html'), web);
  fs.writeFileSync(PROMPTS, prot.prompts);
  fs.writeFileSync(path.join(ROOT, 'app-files', 'Cortex.html'), pc);
  fs.writeFileSync(path.join(ROOT, 'app-files', 'cortex_grabador.py'), grab);
  // copias extra (p. ej. la del PC para probar): node build.js --copia-pc ruta/Cortex.html
  for (let i = 0; i < process.argv.length; i++) if (process.argv[i] === '--copia-pc' && process.argv[i + 1]) fs.writeFileSync(process.argv[i + 1], pc);
  console.log('Cortex montado · versión', build, '· web', (web.length / 1048576).toFixed(2), 'MB · pc', (pc.length / 1048576).toFixed(2), 'MB ·', Object.keys(JSON.parse(prot.prompts)).length, 'instrucciones de la IA en el servidor');
})().catch(e => { console.error('✘ ' + (e.stack || e)); process.exit(1); });
