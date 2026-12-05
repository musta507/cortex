"""Monta un Python de Windows completo (con todo lo que usa el grabador) sin necesidad de Windows.

   Lo usa el Dockerfile de la web: así quien entra en la web se baja el grabador ya con Python dentro,
   sin instalar nada. Sale un .zip con la carpeta «python» lista para usar (python.exe y todo lo demás).

   1. Python y sus librerías del sistema salen de conda-forge (paquetes ya compilados para Windows).
   2. Lo que usa el grabador sale de PyPI, en su versión para Windows (pip --platform win_amd64).
   Uso: python3 tools/python_windows.py salida.zip"""
import io, json, os, re, shutil, subprocess, sys, tarfile, tempfile, urllib.request, zipfile
import zstandard

PYVER = '3.12'
CF = 'https://conda.anaconda.org/conda-forge/win-64/'
PAQUETES = ['streamlink', 'yt-dlp[default,curl-cffi]', 'curl_cffi', 'imageio-ffmpeg', 'websockets', 'numpy', 'onnxruntime-directml', 'pip']
FUERA = {'pip', 'setuptools', 'wheel', 'python_abi', '__win', 'tzdata'}   # pip va aparte; lo demás no hace falta para arrancar


def get(url, n=4):
    for i in range(n):
        try:
            with urllib.request.urlopen(url, timeout=300) as r:
                return r.read()
        except Exception as e:
            if i == n - 1:
                raise
            print('reintento', url, e)


def vkey(v):
    out = []
    for p in re.split(r'[._-]', str(v)):
        m = re.match(r'(\d+)(.*)', p)
        out.append((int(m.group(1)), m.group(2)) if m else (-1, p))
    return out


def cumple(v, spec):
    """¿la versión v cumple «>=3.3,<4.0a0», «3.12.*», «1.2.3», «>=14.42.34433»…?"""
    if not spec or spec == '*':
        return True
    for alt in spec.split('|'):
        ok = True
        for c in alt.split(','):
            c = c.strip()
            m = re.match(r'(>=|<=|>|<|==|!=|~=)?(.+)', c); op, w = m.group(1) or '==', m.group(2)
            if w.endswith('.*'):
                base = w[:-2]
                r = v == base or v.startswith(base + '.')
                ok = ok and (r if op in ('==', '>=') else not r if op == '!=' else ok)
                continue
            a, b = vkey(v), vkey(w)
            ok = ok and {'>=': a >= b, '<=': a <= b, '>': a > b, '<': a < b, '==': a == b or v.startswith(w + '.') if op == '==' and False else a == b, '!=': a != b, '~=': a >= b}[op]
        if ok:
            return True
    return False


def main(out_zip):
    def resolver(repo):
        recs = {}
        for fn, r in {**repo.get('packages', {}), **repo.get('packages.conda', {})}.items():
            recs.setdefault(r['name'], []).append((fn, r))

        def mejor(name, spec=''):
            c = [(fn, r) for fn, r in recs.get(name, []) if cumple(r['version'], spec)]
            if name == 'python':
                c = [(fn, r) for fn, r in c if 'freethreading' not in r['build'] and not re.search(r'cp3\d+t$', r['build'])]   # sin la versión «sin GIL»
            if not c:
                raise LookupError('no encuentro %s %s' % (name, spec))
            return max(c, key=lambda x: (vkey(x[1]['version']), x[1].get('build_number', 0), x[0].endswith('.conda')))

        elegidos, cola = {}, [('python', PYVER + '.*')]
        while cola:
            name, spec = cola.pop()
            if name in elegidos or name in FUERA or name.startswith('__'):
                continue
            fn, r = mejor(name, spec)
            elegidos[name] = fn
            for d in r.get('depends', []):
                parts = d.split(' ')
                cola.append((parts[0], parts[1] if len(parts) > 1 else ''))
        return elegidos

    # primero el índice pequeño (lo último de cada cosa, ~50 MB: poca memoria al montar la web); si no basta, el completo
    print('índice de conda-forge (win-64)…')
    try:
        elegidos = resolver(json.loads(get(CF + 'current_repodata.json')))
    except LookupError as e:
        print('el índice pequeño no basta (%s): uso el completo' % e)
        elegidos = resolver(json.loads(zstandard.ZstdDecompressor().decompress(get(CF + 'repodata.json.zst'), max_output_size=2_000_000_000)))
    print('paquetes de conda:', ', '.join(sorted(elegidos.values())))

    tmp = tempfile.mkdtemp(); root = os.path.join(tmp, 'python'); os.makedirs(root)
    for name, fn in elegidos.items():
        data = get(CF + fn)
        if fn.endswith('.conda'):
            z = zipfile.ZipFile(io.BytesIO(data))
            pkg = [n for n in z.namelist() if n.startswith('pkg-') and n.endswith('.tar.zst')][0]
            raw = zstandard.ZstdDecompressor().stream_reader(io.BytesIO(z.read(pkg)))
            tf = tarfile.open(fileobj=raw, mode='r|')
        else:
            tf = tarfile.open(fileobj=io.BytesIO(data), mode='r:bz2')
        for m in tf:
            if m.name.startswith('info/'):
                continue
            tf.extract(m, root, filter='data') if sys.version_info >= (3, 12) else tf.extract(m, root)
    # las librerías del sistema (ssl, ffi, sqlite…) quedan en Library\bin: se copian junto a python.exe para que se encuentren sin «activar» nada
    lb = os.path.join(root, 'Library', 'bin')
    if os.path.isdir(lb):
        for f in os.listdir(lb):
            if f.lower().endswith('.dll') and not os.path.exists(os.path.join(root, f)):
                shutil.copy2(os.path.join(lb, f), os.path.join(root, f))
    if not os.path.exists(os.path.join(root, 'python.exe')):
        raise SystemExit('no ha salido python.exe')
    # lo que usa el grabador, en su versión para Windows
    sp = os.path.join(root, 'Lib', 'site-packages'); os.makedirs(sp, exist_ok=True)
    pv = PYVER.replace('.', '')
    subprocess.check_call([sys.executable, '-m', 'pip', 'install', '--quiet', '--no-cache-dir', '--target', sp, '--platform', 'win_amd64',
                           '--python-version', PYVER, '--implementation', 'cp', '--abi', 'cp' + pv, '--abi', 'abi3', '--abi', 'none',
                           '--only-binary=:all:', '--upgrade', *PAQUETES])
    # los .exe que pip deja en site-packages\bin (streamlink.exe, yt-dlp.exe…) se lanzan con «python -m»: no hacen falta
    shutil.rmtree(os.path.join(sp, 'bin'), ignore_errors=True)
    for d in ('Library/include', 'Library/lib', 'include', 'libs', 'Lib/test', 'Lib/idlelib', 'Lib/tkinter', 'tcl', 'Lib/ensurepip', 'conda-meta'):
        shutil.rmtree(os.path.join(root, d), ignore_errors=True)
    with open(os.path.join(root, 'cortex-python.txt'), 'w') as f:
        f.write('Python de Windows para el grabador de Cortex\n' + '\n'.join(sorted(elegidos.values())) + '\n')
    print('comprimiendo…')
    with zipfile.ZipFile(out_zip, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for d, _, fs in os.walk(root):
            for f in fs:
                p = os.path.join(d, f)
                if f.endswith('.pyc') or '__pycache__' in p:
                    continue
                z.write(p, os.path.relpath(p, tmp))
    shutil.rmtree(tmp, ignore_errors=True)
    print('listo:', out_zip, round(os.path.getsize(out_zip) / 1e6), 'MB')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'python-windows.zip')
