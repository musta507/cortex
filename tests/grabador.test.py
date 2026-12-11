# El grabador: seguir en la misma carpeta, borrar trozos viejos, trabajos que se levantan solos, registro limitado y pausa por disco lleno.
# Trabaja con una copia en una carpeta temporal (nunca toca grabaciones de verdad).
import sys, os, time, json, importlib.util, threading, tempfile, shutil
G = tempfile.mkdtemp(prefix='cortex-grabador-')
shutil.copy(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'grabador', 'cortex_grabador.py'), G)
spec = importlib.util.spec_from_file_location('gr', os.path.join(G, 'cortex_grabador.py')); gr = importlib.util.module_from_spec(spec); spec.loader.exec_module(gr)
D = gr.DIRS; os.makedirs(D, exist_ok=True)
def mk(name, upd, seg=True, segs=()):
    d = os.path.join(D, name); os.makedirs(os.path.join(d, 'seg'), exist_ok=True); os.makedirs(os.path.join(d, 'aud'), exist_ok=True)
    open(os.path.join(d, 'seg', 'r3_00001.mp4'), 'wb').write(b'x' * 100000)
    open(os.path.join(d, 'aud', 'live_4_1.pcm'), 'wb').write(b'x' * 1000)
    json.dump({'slug': name.split('_')[0], 'started': upd - 3000, 'updated': upd, 'chat': 55}, open(os.path.join(d, 'status.json'), 'w'))
    with open(os.path.join(d, 'segments.jsonl'), 'w') as f:
        for s in segs: f.write(json.dumps(s) + '\n')
    for p in [d, os.path.join(d, 'status.json')]: os.utime(p, (upd, upd))
    return d
now = time.time()
viejo = mk('westcol_20261120_2200', now - 5 * 86400)
reciente = mk('westcol_20261124_1700', now - 300, segs=[{'f': 'seg/r2_00007.mp4', 'wav': 'seg/r2_00007.wav', 't0': 1, 't1': 2}])
otro = mk('zelika_20261123_1000', now - 30 * 3600)
# 1) seguir en la misma carpeta
class Fake(gr.Session):
    def __init__(self, slug): self.slug = slug
r = Fake('westcol').recent_dir()
ok = []
ok.append(bool(r) and os.path.basename(r[0]) == 'westcol_20261124_1700' and r[4] == 4)
print('1 misma carpeta:', os.path.basename(r[0]) if r else None, '| inicio conservado:', r and round(now - r[1]) == 3300, '| chat:', r and r[2], '| trozos:', r and len(r[3]), '| tanda siguiente empieza tras la', r and r[4])
print('  canal sin directo reciente:', Fake('zelika').recent_dir())
# 2) borrar trozos de directos viejos (3 días)
gr.clean_old_lives()
ok.append(not os.path.exists(os.path.join(viejo, 'seg')) and os.path.exists(os.path.join(reciente, 'seg')) and os.path.exists(os.path.join(otro, 'seg')))
print('2 viejo (5 días) sin trozos:', not os.path.exists(os.path.join(viejo, 'seg')) and not os.path.exists(os.path.join(viejo, 'aud')), '| conserva su chat/momentos:', os.path.exists(os.path.join(viejo, 'status.json')))
print('  reciente intacto:', os.path.exists(os.path.join(reciente, 'seg')), '| de ayer intacto (sin poco disco):', os.path.exists(os.path.join(otro, 'seg')))
gr.disk_free_gb = lambda: 8.0
gr.clean_old_lives(force=True)
ok.append(not os.path.exists(os.path.join(otro, 'seg')) and os.path.exists(os.path.join(reciente, 'seg')))
print('  con poco disco (8 GB) también el de hace 30 h:', not os.path.exists(os.path.join(otro, 'seg')), '| el de hace 5 min se queda:', os.path.exists(os.path.join(reciente, 'seg')))
# 3) trabajos que se levantan solos
n = [0]
def falla_dos():
    n[0] += 1
    if n[0] < 3: raise RuntimeError('fallo de prueba %d' % n[0])
_real_sleep = gr.time.sleep; gr.time.sleep = lambda s: None
gr.forever(falla_dos)()
ok.append(n[0] == 3)
print('3 se vuelve a poner en marcha: intentos =', n[0])
# 4) registro limitado
open(gr.LOGF, 'w').write('x' * (3 * 1024 * 1024)); gr._log_n[0] = 0; gr.log('prueba')
ok.append(os.path.getsize(gr.LOGF) < 1000)
print('4 registro:', os.path.getsize(gr.LOGF), 'bytes; antiguo guardado:', os.path.exists(os.path.join(gr.BASE, 'grabador.old.log')))
# 5) pausa por disco lleno
vals = iter([1.0, 1.0, 1.0, 9.0, 9.0, 9.0, 9.0, 9.0, 9.0])
gr.disk_free_gb = lambda: next(vals, 9.0)
class S2(gr.Session):
    def __init__(self): self.slug = 'westcol'; self.alive = True; self.dir = reciente; self.t0 = now; self.segs = []; self.nchat = 0; self.err = ''; self.test = None; self.client = ''
s2 = S2(); s2.wait_disk()
ok.append(not s2.disk_paused)
print('5 pausa y sigue:', not s2.disk_paused, '| estado guardado:', json.load(open(os.path.join(reciente, 'status.json'))).get('disco_gb'))

# 6) directos de Kick para «¿A quién clipeas hoy?»: Cortex deja la petición y el grabador contesta
LIST = {'data': [{'session_title': 'APOSTANDO TODO', 'viewer_count': 48200, 'start_time': '2026-11-28 06:00:00', 'thumbnail': {'src': 'https://img/t.webp'}, 'categories': [{'name': 'Just Chatting'}], 'channel': {'slug': 'westcol', 'user': {'username': 'WestCOL', 'profile_pic': 'https://img/a.webp'}}},
                 {'session_title': 'bonus', 'viewer_count': 900, 'categories': [{'name': 'Slots'}], 'channel': {'slug': 'otro', 'user': {'username': 'Otro'}}}]}
CH = {'westcol': {'slug': 'westcol', 'user': {'username': 'WestCOL'}, 'livestream': {'is_live': True, 'session_title': 'APOSTANDO', 'viewer_count': 48000, 'categories': [{'name': 'Just Chatting'}]}},
      'pablo': {'slug': 'pablo', 'user': {'username': 'Pablo'}, 'livestream': None}}
time.sleep = _real_sleep
gr.http_json = lambda url, timeout=20: LIST if 'livestreams/es' in url else CH.get(url.rsplit('/', 1)[1]) if '/channels/' in url else None
gr.tw_gql = lambda *a, **k: None   # las pruebas no salen a internet
threading.Thread(target=gr.kick_loop, daemon=True).start(); time.sleep(0.4)
def pide(rid, q):
    json.dump(q, open(os.path.join(gr.KJ, 'req', rid + '.json'), 'w'))
    for _ in range(40):
        time.sleep(0.1); p = os.path.join(gr.KJ, 'out', rid + '.json')
        if os.path.exists(p):
            try: return json.load(open(p, encoding='utf-8'))
            except Exception: pass
a = pide('a', {'kind': 'live'}); b = pide('b', {'kind': 'canales', 'slugs': ['westcol', 'pablo']}); c = pide('c', {'kind': 'buscar', 'q': 'https://kick.com/pablo'})
ok.append(bool(a and b and c) and [x['slug'] for x in a['items']] == ['westcol', 'otro'] and a['items'][0]['viewers'] == 48200 and a['items'][0]['thumb'] and
          [(x['slug'], x['live']) for x in b['items']] == [('westcol', True), ('pablo', False)] and c['items'][0]['slug'] == 'pablo' and not os.path.exists(os.path.join(gr.KJ, 'req', 'a.json')))
print('6 directos de Kick:', a and [x['slug'] for x in a['items']], '| canales:', b and [(x['slug'], x['live']) for x in b['items']], '| buscar enlace:', c and c['items'][0]['slug'])

# 7) Twitch y YouTube: nombres con su plataforma, listas en español, canal, buscador y chat
n = gr.norm_slug
ok.append([n('WestCOL'), n('@westcol'), n('https://kick.com/westcol?x=1'), n('https://www.twitch.tv/Ibai'), n('twitch.tv/ibai/videos'), n('tw.ibai'), n('https://www.youtube.com/@AuronPlay/live'), n('yt.auronplay'),
           n('https://www.youtube.com/channel/UCabcdefghijklmnopqrSTUV')] == ['westcol', 'westcol', 'westcol', 'tw.ibai', 'tw.ibai', 'tw.ibai', 'yt.auronplay', 'yt.auronplay', 'yt.ucabcdefghijklmnopqrstuv'] and
          [gr.page_url('westcol'), gr.page_url('tw.ibai'), gr.page_url('yt.auronplay'), gr.page_url('yt.ucabcdefghijklmnopqrstuv')] ==
          ['https://kick.com/westcol', 'https://www.twitch.tv/ibai', 'https://www.youtube.com/@auronplay/live', 'https://www.youtube.com/channel/UCabcdefghijklmnopqrSTUV/live'])
print('7 nombres y enlaces:', ok[-1])
asked = []
def tw_fake(query, variables=None, timeout=15):
    asked.append(query)
    node = lambda login, v, lang: {'id': '1', 'viewersCount': v, 'createdAt': '2026-12-01T22:00:00Z', 'previewImageURL': 'https://img/p.jpg', 'game': {'name': 'just', 'displayName': 'Just Chatting'},
                                   'broadcaster': {'login': login, 'displayName': login.title(), 'profileImageURL': 'https://img/a.png', 'broadcastSettings': {'title': 'hola', 'language': lang}}}
    if 'streams(' in query:
        if 'first: 30' not in query: return {'errors': [{'message': "argument 'first' value must be between 1 and 30."}]}   # lo que contestó Twitch de verdad a «first: 40»
        if 'broadcasterLanguages' in query: return {'errors': [{'message': 'Unknown argument'}]}                       # forma que Twitch ya no acepta
        if 'options: {sort: VIEWER_COUNT, languages' in query: return {'data': {'streams': {'edges': []}}}
        return {'data': {'streams': {'edges': [{'node': node('rubius', 9000, 'ES')}, {'node': node('ibai', 52000, 'ES')}, {'node': node('guiri', 100, 'EN')}]}}}
    if 'searchUsers' in query:
        return {'data': {'searchUsers': {'edges': [{'node': {'login': 'ibaillanos', 'displayName': 'IbaiLlanos', 'stream': None, 'broadcastSettings': {'title': ''}}}]}}}
    l = (variables or {}).get('l')
    if l == 'caido': return None
    if l == 'nadie': return {'data': {'user': None}}
    return {'data': {'user': {'login': l, 'displayName': l.title(), 'profileImageURL': '', 'broadcastSettings': {'title': 'en vivo'}, 'stream': {'id': '9', 'viewersCount': 52000, 'game': {'name': 'x'}} if l == 'ibai' else None}}}
gr.tw_gql = tw_fake
tl, nota = gr.twitch_live_list(); n1 = len(asked); gr.twitch_live_list()
ok.append([(x['slug'], x['viewers'], x['plat']) for x in tl] == [('tw.ibai', 52000, 'tw'), ('tw.rubius', 9000, 'tw')] and tl[0]['cat'] == 'Just Chatting' and tl[0]['live'] and not nota and len(asked) == n1 and
          [gr.twitch_live('ibai'), gr.twitch_live('rubius'), gr.twitch_live('nadie'), gr.twitch_live('caido')] == [True, False, False, None])
print('  Twitch en español:', [(x['slug'], x['viewers']) for x in tl], '| formas probadas:', n1, '| en directo/no/no existe/no contesta:', [gr.twitch_live('ibai'), gr.twitch_live('rubius'), gr.twitch_live('nadie'), gr.twitch_live('caido')])
YT = [{'id': 'vid1', 'title': 'DIRECTO', 'channel': 'AuronPlay', 'channel_id': 'UC' + 'a' * 22, 'uploader_id': '@AuronPlay', 'live_status': 'is_live', 'concurrent_view_count': 31000},
      {'id': 'vid9', 'title': 'vídeo normal colado como directo', 'channel': 'Raro', 'channel_id': 'UC' + 'z' * 22, 'uploader_id': '@raro', 'live_status': 'is_live', 'concurrent_view_count': 1551078},
      {'id': 'vid8', 'title': 'directo sin recuento', 'channel': 'SinCuenta', 'channel_id': 'UC' + 'y' * 22, 'uploader_id': '@sincuenta', 'live_status': 'is_live', 'view_count': 900000},
      {'id': 'vid7', 'title': 'EN VIVO: últimas noticias', 'channel': 'C5N', 'channel_id': 'UC' + 'n' * 22, 'uploader_id': '@c5n', 'live_status': 'is_live', 'concurrent_view_count': 44932},
      {'id': 'vid6', 'title': 'Partida en directo', 'channel': 'ChessBase India', 'channel_id': 'UC' + 'h' * 22, 'uploader_id': '@chessbaseindia', 'live_status': 'is_live', 'concurrent_view_count': 97133},
      {'id': 'vid2', 'title': 'viejo', 'channel': 'Otro', 'channel_id': 'UC' + 'b' * 22, 'uploader_id': '@otro', 'live_status': 'was_live', 'view_count': 5},
      {'id': 'vid3', 'title': 'sin arroba', 'channel': 'Canal Tres', 'channel_id': 'UC' + 'Cd' * 11, 'live_status': 'is_live', 'concurrent_view_count': 400}]
def run_fake(cmd, timeout=120):
    u = cmd[-1]
    if 'results?search_query=' in u: return 0, '\n'.join(json.dumps(x) for x in YT), ''
    if '@auronplay/live' in u and '-j' in cmd: return 0, json.dumps(dict(YT[0], is_live=True, release_timestamp=1796166000)), ''
    if '@auronplay/live' in u and '-g' in cmd: return 0, 'https://manifest.googlevideo.com/x.m3u8\n', ''
    if 'twitch.tv/ibai' in u: return 0, 'https://usher.ttvnw.net/ibai.m3u8\n', ''
    return 1, '', 'ERROR: The channel is not currently live'
gr.run = run_fake
yl, nota = gr.youtube_live_list(wait=5)
yc, yo = gr.youtube_channel('yt.auronplay'), gr.youtube_channel('yt.dormido')
ok.append([(x['slug'], x['viewers']) for x in yl] == [('yt.auronplay', 31000), ('yt.' + ('UC' + 'Cd' * 11).lower(), 400), ('yt.sincuenta', 0)] and not nota and yc['live'] and yc['viewers'] == 31000 and yc['started'].startswith('2026-12-0') and
          yo['live'] is False and gr.page_url(yl[1]['slug']).endswith('/channel/UC' + 'Cd' * 11 + '/live') and
          [gr.live_now('yt.auronplay'), gr.live_now('yt.dormido'), gr.live_now('tw.ibai'), gr.live_now('westcol')] == [True, False, True, True] and
          [gr.kick_stream_url('tw.ibai'), gr.kick_stream_url('yt.auronplay'), gr.kick_stream_url('yt.dormido')] == ['https://usher.ttvnw.net/ibai.m3u8', 'https://manifest.googlevideo.com/x.m3u8', None])
print('  YouTube en español:', [(x['slug'], x['viewers']) for x in yl], '| canal en directo:', yc['live'], yc['viewers'], '| dormido:', yo['live'], '| vídeo:', gr.kick_stream_url('tw.ibai'), gr.kick_stream_url('yt.auronplay'))
d = pide('d', {'kind': 'live', 'plat': 'tw'}); e = pide('e', {'kind': 'live', 'plat': 'yt'}); f = pide('f', {'kind': 'live'})
g = pide('g', {'kind': 'canales', 'slugs': ['westcol', 'tw.ibai', 'yt.auronplay', 'tw.caido']}); h = pide('h', {'kind': 'buscar', 'q': 'ibai'}); i = pide('i', {'kind': 'buscar', 'q': 'https://www.twitch.tv/ibai'})
ok.append(bool(d and e and f and g and h and i) and d['items'][0]['slug'] == 'tw.ibai' and e['items'][0]['slug'] == 'yt.auronplay' and f['items'][0]['slug'] == 'westcol' and f['items'][0]['plat'] == 'kick' and
          [(x['slug'], x['live']) for x in g['items']] == [('westcol', True), ('tw.ibai', True), ('yt.auronplay', True), ('tw.caido', False)] and
          h['items'][0]['slug'] == 'tw.ibai' and 'tw.ibaillanos' in [x['slug'] for x in h['items']] and [x['slug'] for x in i['items']] == ['tw.ibai'])
print('  Cortex pregunta · Twitch:', d and d['items'][0]['slug'], '| YouTube:', e and e['items'][0]['slug'], '| sin plataforma (Kick):', f and f['items'][0]['slug'], '| tus canales:', g and [(x['slug'], x['live']) for x in g['items']], '| buscar «ibai»:', h and [x['slug'] for x in h['items']])
c1 = gr.twitch_chat_line('@badge-info=;color=#FF0000;display-name=Pepe :pepe!pepe@pepe.tmi.twitch.tv PRIVMSG #ibai :JAJAJA clipea eso')
ok.append(c1 == ('pepe', 'JAJAJA clipea eso') and gr.twitch_chat_line(':tmi.twitch.tv 001 justinfan1 :Welcome, GLHF!') is None and gr.twitch_chat_line(':a!a@a.tmi.twitch.tv PRIVMSG #ibai :\x01ACTION baila\x01') == ('a', 'baila'))
print('  chat de Twitch:', c1)


# 8) «Editar del directo»: del clip de un clipper al trozo del directo original (grabado en el PC o guardado en la plataforma)
import subprocess, importlib
spec = importlib.util.spec_from_file_location('gr2', os.path.join(G, 'cortex_grabador.py')); g2 = importlib.util.module_from_spec(spec); spec.loader.exec_module(g2)   # sin los dobles de las pruebas de arriba
FFX = g2.FF
def ff(*a): subprocess.run([FFX, '-v', 'error', '-y'] + list(a), check=True)
os.makedirs(g2.DL, exist_ok=True); os.makedirs(os.path.join(g2.DL, 'req'), exist_ok=True); os.makedirs(os.path.join(g2.DL, 'out'), exist_ok=True)
directo = os.path.join(G, 'directo.mp4')     # 4 minutos de «directo»: ruido que cambia sin parar (cada instante suena distinto)
ff('-f', 'lavfi', '-i', 'testsrc2=s=320x180:r=15:d=240', '-f', 'lavfi', '-i', 'anoisesrc=d=240:c=pink:r=44100:a=0.5:seed=7', '-filter:a', 'tremolo=f=0.7:d=0.9', '-c:v', 'libx264', '-preset', 'ultrafast', '-g', '15', '-c:a', 'aac', '-b:a', '96k', '-shortest', directo)
clipc = os.path.join(g2.DL, 'clipper.mp4')   # el clip del clipper: del 2:10 al 2:32, vertical, recomprimido y con otro volumen
ff('-ss', '130', '-t', '22', '-i', directo, '-vf', 'crop=100:180,scale=180:320', '-af', 'volume=0.6', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-b:a', '64k', clipc)
ajeno = os.path.join(g2.DL, 'ajeno.mp4')     # un clip que no es de ese directo
ff('-f', 'lavfi', '-i', 'testsrc2=s=180x320:r=15:d=15', '-f', 'lavfi', '-i', 'anoisesrc=d=15:c=pink:r=44100:a=0.5:seed=99', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest', ajeno)
# a) grabado en este ordenador: 12 trozos de 20 s que acabaron hace una hora
T0 = time.time() - 3600 - 240
sd = os.path.join(g2.DIRS, 'westcol_20261208_2000'); os.makedirs(os.path.join(sd, 'seg'), exist_ok=True); os.makedirs(os.path.join(sd, 'aud'), exist_ok=True)
with open(os.path.join(sd, 'segments.jsonl'), 'w') as f:
    for i in range(12):
        ff('-ss', str(i * 20), '-t', '20', '-i', directo, '-c', 'copy', os.path.join(sd, 'seg', 'r1_%05d.mp4' % i))
        f.write(json.dumps({'f': 'seg/r1_%05d.mp4' % i, 'wav': 'seg/r1_%05d.wav' % i, 't0': T0 + i * 20, 't1': T0 + i * 20 + 20}) + '\n')
json.dump({'slug': 'westcol', 'started': T0, 'updated': T0 + 240}, open(os.path.join(sd, 'status.json'), 'w'))
def orig(rid, q):
    g2.orig_one(rid, dict(q, kind='original'))
    return json.load(open(os.path.join(g2.DL, 'out', rid + '.json'), encoding='utf-8'))
def dur_of(path):
    r = subprocess.run([FFX, '-i', path], capture_output=True).stderr.decode('utf-8', 'ignore'); m = __import__('re').search(r'Duration: (\d+):(\d+):([\d.]+)', r)
    return int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3)) if m else 0
g2.orig_vods = lambda slug, ts: []
g2.orig_live = lambda slug, ts: None      # nadie está en directo (las pruebas no salen a internet)
o1 = orig('o1', {'clip': 'descargas/clipper.mp4', 'slug': 'westcol', 'ts': T0 + 600})
f1 = os.path.join(g2.BASE, o1.get('file', 'x'))
ok.append(o1.get('status') == 'done' and o1['donde'] == 'pc' and abs(o1['en'] - 130) < 1.5 and abs(o1['dur'] - 22) < 3 and os.path.exists(f1) and abs(o1['offset'] - 30) < 1.5 and 70 < dur_of(f1) <= 121)
print('8 del clip al directo grabado en el PC:', o1.get('status'), o1.get('donde'), '| segundo del directo:', o1.get('en'), '(era 130) | en el archivo:', o1.get('offset'), '| trozo de', round(dur_of(f1)) if os.path.exists(f1) else None, 's')
# b) no está grabado: se busca en el directo guardado de la plataforma (aquí, un archivo que hace de VOD de Kick), por bloques y solo el sonido
g2.ORIG_BLOQUE, g2.ORIG_SOLAPE = 60, 20
pedidos = []
real_audio = g2.vod_audio
def audio_espia(v, a, b, wav, stop=None): pedidos.append((a, b)); return real_audio(v, a, b, wav, stop)
g2.vod_audio = audio_espia
VOD = {'plat': 'kick', 'id': 'vod1', 'url': 'https://kick.com/ibai/videos/vod1', 'src': directo, 'start': T0, 'dur': 240.0, 'live': False, 'title': 'DIRECTO DE PRUEBA'}
g2.orig_vods = lambda slug, ts: [dict(VOD)] if slug == 'ibai' else []
o2 = orig('o2', {'clip': 'descargas/clipper.mp4', 'slug': 'ibai', 'ts': T0 + 200})     # subido en el 3:20 del directo: se empieza a escuchar por ahí, hacia atrás
f2 = os.path.join(g2.BASE, o2.get('file', 'x'))
ok.append(o2.get('status') == 'done' and o2['donde'] == 'vod' and abs(o2['en'] - 130) < 1.5 and abs(o2['offset'] - 30) < 1.5 and 75 < dur_of(f2) < 95 and pedidos[0][0] == 180 and len(pedidos) <= 3 and o2['titulo'] == 'DIRECTO DE PRUEBA')
print('  del clip al directo guardado (VOD):', o2.get('status'), o2.get('donde'), '| segundo:', o2.get('en'), '| en el archivo:', o2.get('offset'), '| trozo de', round(dur_of(f2)) if os.path.exists(f2) else None, 's | bloques escuchados:', pedidos)
n0 = len(pedidos); o2b = orig('o2b', {'clip': 'descargas/clipper.mp4', 'slug': 'ibai', 'ts': T0 + 200})
ok.append(o2b.get('status') == 'done' and len(pedidos) < n0 + 2)
print('  otro clip del mismo directo: bloques ya escuchados que no se vuelven a bajar:', n0 + 2 - len(pedidos), 'de 2')
# c) errores claros: un clip de otro directo, un canal sin directos, y cancelar
o3 = orig('o3', {'clip': 'descargas/ajeno.mp4', 'slug': 'ibai', 'ts': T0 + 200})
o4 = orig('o4', {'clip': 'descargas/clipper.mp4', 'slug': 'nadie', 'ts': T0 + 200})
o5 = orig('o5', {'clip': '../fuera.mp4', 'slug': 'ibai', 'ts': T0})
open(os.path.join(g2.DL, 'req', 'o6.stop'), 'w').write('1'); o6 = orig('o6', {'clip': 'descargas/clipper.mp4', 'slug': 'ibai', 'ts': T0 + 200})
ok.append((o3.get('code'), o4.get('code'), o5.get('code'), o6.get('code')) == ('nomomento', 'nodirecto', 'clip', 'cancelado') and len(o3.get('visto') or []) == 1)
print('  errores:', [(o.get('code'), o.get('error')) for o in (o3, o4, o5, o6)])
# d) lo que contestan Kick y Twitch → la lista de directos guardados (el más cercano a la subida primero)
spec3 = importlib.util.spec_from_file_location('gr3', os.path.join(G, 'cortex_grabador.py')); g3 = importlib.util.module_from_spec(spec3); spec3.loader.exec_module(g3)
g3.http_json = lambda url, timeout=20: [{'id': 1, 'start_time': '2026-12-08 20:00:00', 'duration': 7200000, 'source': 'https://stream.kick.com/a/master.m3u8', 'session_title': 'ayer', 'video': {'uuid': 'u-1'}},
                                        {'id': 2, 'start_time': '2026-12-09 20:00:00', 'duration': 3600000, 'source': 'https://stream.kick.com/b/master.m3u8', 'session_title': 'hoy', 'video': {'uuid': 'u-2'}},
                                        {'id': 3, 'start_time': '2026-12-10 20:00:00', 'duration': 3600000, 'source': 'https://stream.kick.com/c/master.m3u8', 'session_title': 'mañana', 'video': {'uuid': 'u-3'}}] if url.endswith('/channels/westcol/videos') else None
g3.tw_gql = lambda q, v=None, timeout=15: {'data': {'user': {'videos': {'edges': [{'node': {'id': '777', 'title': 'charlando', 'createdAt': '2026-12-09T18:00:00Z', 'lengthSeconds': 5400}}]}}}} if 'ARCHIVE' in q and v == {'l': 'ibai'} else None
tsx = g3.iso_ts('2026-12-09 21:30:00')
kv_, tv_ = g3.orig_vods('westcol', tsx), g3.orig_vods('tw.ibai', tsx)
mv = g3.m3u8_variants('https://stream.kick.com/b/master.m3u8', '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=8000000,RESOLUTION=1920x1080\n1080p60/playlist.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=230000,RESOLUTION=284x160\n160p30/playlist.m3u8\n')
ok.append([v['title'] for v in kv_] == ['hoy', 'ayer'] and kv_[0]['dur'] == 3600 and kv_[0]['url'].endswith('/westcol/videos/u-2') and [(v['id'], v['dur'], v['url']) for v in tv_] == [('777', 5400.0, 'https://www.twitch.tv/videos/777')] and
          [u for _, u in mv] == ['https://stream.kick.com/b/160p30/playlist.m3u8', 'https://stream.kick.com/b/1080p60/playlist.m3u8'])
print('  directos guardados · Kick:', [v['title'] for v in kv_], '| Twitch:', [(v['id'], v['dur']) for v in tv_], '| calidades de Kick (baja para escuchar, alta para el trozo):', [u.rsplit('/', 2)[1] for _, u in mv])

# 9) Música viral: canciones en tendencia (Centro Creativo de TikTok), buscador y el audio de una canción, sin salir a internet
spec4 = importlib.util.spec_from_file_location('gr4', os.path.join(G, 'cortex_grabador.py')); g4 = importlib.util.module_from_spec(spec4); spec4.loader.exec_module(g4)
for dd in ('req', 'out'): os.makedirs(os.path.join(g4.DL, dd), exist_ok=True)
def cancion(c, i, api=True):
    if api: return {'clip_id': 'c%s%d' % (c, i), 'song_id': str(7000000000000000000 + i), 'title': 'Canción %s %d' % (c, i), 'author': 'Artista %d' % i, 'cover': 'https://p16.tiktokcdn.com/%s%d.jpeg' % (c, i), 'duration': 60,
                    'rank': i, 'rank_diff': 0 if i % 4 == 0 else i, 'rank_diff_type': i % 4 + 1, 'country_code': c, 'related_items': [{'item_id': 7300000000000000000 + i}], 'music_url': 'https://sf16-ies-music-sg.tiktokcdn.com/obj/%s%d.mp3' % (c, i), 'trend': [{'time': 1, 'value': 0.5}]}
    return {'clipId': 'c%s%d' % (c, i), 'songId': str(7000000000000000000 + i), 'title': 'Canción %s %d' % (c, i), 'author': 'Artista %d' % i, 'cover': 'x', 'rank': i, 'rankDiff': 2, 'rankDiffType': 3, 'countryCode': c}
def pagina(arr): return ('<html><script id="__NEXT_DATA__" type="application/json">%s</script></html>' % json.dumps({'props': {'pageProps': {'dehydratedState': {'queries': [{'state': {'data': {'pages': [{'soundList': arr}]}}}]}}}})).encode()
MP3 = b'ID3' + b'\x01' * 20000
M4A = b'\x00\x00\x00\x20ftypM4A ' + b'\x02' * 20000
modo4, vistos4 = ['lista'], []
def get_fake(url, headers=None, timeout=25):
    vistos4.append((url, dict(headers or {})))
    if url.startswith(g4.CC_PAGE):
        if modo4[0] == 'bloqueo': return 403, b'<html><body>Access Denied</body></html>'
        c = 'US' if modo4[0] == 'otro' else url.split('countryCode=')[1][:2]
        return 200, pagina([cancion(c, i, False) for i in (2, 1, 3)])
    if url.startswith(g4.CC_API):
        if modo4[0] != 'lista': return 200, json.dumps({'code': 40101, 'msg': 'no permission'}).encode()
        c, pg = url.split('country_code=')[1][:2], int(url.split('page=')[1][0])
        return 200, json.dumps({'code': 0, 'data': {'sound_list': [cancion(c, i) for i in range(1 + 20 * (pg - 1), 21 + 20 * (pg - 1))]}} if pg < 3 else {'code': 40101, 'msg': 'please login'}).encode()
    if url == 'https://sf16-ies-music-sg.tiktokcdn.com/obj/buena.mp3': return 200, MP3
    if url == 'https://sf16-ies-music-sg.tiktokcdn.com/obj/caducada.mp3': return 403, b'<html>Forbidden</html>'
    if url == 'https://sf16-ies-music-sg.tiktokcdn.com/obj/deficha.m4a': return 200, M4A
    if '/video/7300000000000000001' in url:
        return 200, ('<html><script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application/json">%s</script></html>' % json.dumps({'__DEFAULT_SCOPE__': {'webapp.video-detail': {'itemInfo': {'itemStruct': {'id': '1', 'music': {'id': '7000000000000000001', 'title': 'x', 'playUrl': 'https://sf16-ies-music-sg.tiktokcdn.com/obj/deficha.m4a'}}}}}})).encode()
    return 404, b''
g4.http_get = get_fake; g4.time.sleep = lambda s: None
def musica(rid, q, fn=None):
    (fn or g4.musica_one)(rid, q); o = json.load(open(os.path.join(g4.DL, 'out', rid + '.json'), encoding='utf-8'))
    o['items'] = [json.loads(l) for l in open(os.path.join(g4.BASE, o['file']), encoding='utf-8')] if o.get('file', '').endswith('.jsonl') else None
    return o
m1 = musica('m1', {'kind': 'musica', 'modo': 'top', 'country': 'es', 'period': 30})
ok.append(m1['status'] == 'done' and m1['via'] == 'lista' and m1['country'] == 'ES' and m1['login'] and len(m1['items']) == 40 and [x['rank'] for x in m1['items'][:3]] == [1, 2, 3] and m1['items'][0]['title'] == 'Canción ES 1' and
          m1['items'][0]['audio'].endswith('ES1.mp3') and m1['items'][0]['vids'] == ['https://www.tiktok.com/@/video/7300000000000000001'] and [x['mov'] for x in m1['items'][:4]] == ['igual', 'baja', 'nuevo', 'sube'] and
          any('period=30' in u and 'country_code=ES' in u and h.get('Referer') for u, h in vistos4))
print('9 música en tendencia (lista directa):', m1['status'], m1.get('via'), m1.get('country'), len(m1['items'] or []), 'canciones | sube/baja:', [x['mov'] for x in m1['items'][:4]], '| más hojas piden sesión:', m1.get('login'))
modo4[0] = 'escrito'; m2 = musica('m2', {'kind': 'musica', 'modo': 'top', 'country': 'MX'})
modo4[0] = 'otro'; m3 = musica('m3', {'kind': 'musica', 'modo': 'top', 'country': 'CO'})
modo4[0] = 'bloqueo'; m4 = musica('m4', {'kind': 'musica', 'modo': 'top', 'country': 'ES'})
ok.append(m2['via'] == 'escrito' and m2['country'] == 'MX' and [x['rank'] for x in m2['items']] == [1, 2, 3] and m2['items'][0]['mov'] == 'baja' and
          m3['via'] == 'otro-pais' and m3['country'] == 'US' and m3['pedido'] == 'CO' and len(m3['items']) == 3 and m4['status'] == 'done' and m4['n'] == 0 and 'Access Denied' in m4.get('vacio', ''))
print('  sin lista directa: lo escrito en la página:', m2['via'], len(m2['items']), '| TikTok da otro país:', m3['via'], m3['country'], '| bloqueado:', m4['n'], repr(m4.get('vacio')))
g4.run = lambda cmd, timeout=120: (0, json.dumps({'entries': [{'id': 'abcDEF12345', 'title': 'La Morocha (Video Oficial)', 'channel': 'Luck Ra', 'duration': 172, 'view_count': 5}, {'id': 'largo000000', 'title': 'Mix 2 horas', 'duration': 7200}, {'id': '<mal>', 'title': 'x'}]}), '') if cmd[-1] == 'ytsearch15:la morocha' else (1, '', 'ERROR')
m5 = musica('m5', {'kind': 'musica', 'modo': 'buscar', 'q': 'la morocha'})
ok.append(m5['via'] == 'youtube' and [(x['id'], x['artist'], x['src'], x['yt']) for x in m5['items']] == [('yt:abcDEF12345', 'Luck Ra', 'youtube', 'https://www.youtube.com/watch?v=abcDEF12345')])
print('  buscar (YouTube):', [(x['id'], x['title']) for x in m5['items']])
# el audio: directo → ficha de un vídeo que la usa → el sonido de ese vídeo (yt-dlp)
yt_pedidos = []
def ytdlp_fake(args, url, stop=None, timeout=900):
    yt_pedidos.append(url); o = args[args.index('-o') + 1]
    if 'falla' in url: return 1, '', 'ERROR: Video not available'
    open(o.replace('%(ext)s', 'm4a'), 'wb').write(M4A); return 0, '', ''
g4.ytdlp_stop = ytdlp_fake
A = lambda rid, q: musica(rid, dict(q, kind='musica_audio'), g4.musica_audio_one)
a1 = A('a1', {'id': '7000000000000000001', 'audio': 'https://sf16-ies-music-sg.tiktokcdn.com/obj/buena.mp3'})
a2 = A('a2', {'id': '7000000000000000001', 'audio': 'https://sf16-ies-music-sg.tiktokcdn.com/obj/caducada.mp3', 'vids': ['https://www.tiktok.com/@/video/7300000000000000001']})
a3 = A('a3', {'id': '7000000000000000009', 'audio': '', 'vids': ['https://www.tiktok.com/@clipero/video/7300000000000000009']})
a4 = A('a4', {'id': 'yt:abcDEF12345', 'yt': 'https://www.youtube.com/watch?v=abcDEF12345'})
a5 = A('a5', {'id': '1', 'audio': 'https://evil.example/x.mp3', 'vids': ['https://evil.example/@a/video/1', 'file:///etc/passwd'], 'yt': 'https://evil.example/watch?v=1'})
a6 = A('a6', {'id': '2', 'vids': ['https://www.tiktok.com/@falla/video/99']})
leer = lambda o: open(os.path.join(g4.BASE, o['file']), 'rb').read() if o.get('file') else b''
ok.append((a1['status'], a1['via'], a1['ext']) == ('done', 'directo', 'mp3') and leer(a1) == MP3 and (a2['via'], a2['ext']) == ('ficha', 'm4a') and leer(a2) == M4A and (a3['via'], a3['ext']) == ('video', 'm4a') and
          (a4['via'], a4['ext']) == ('youtube', 'm4a') and yt_pedidos == ['https://www.tiktok.com/@clipero/video/7300000000000000009', 'https://www.youtube.com/watch?v=abcDEF12345', 'https://www.tiktok.com/@falla/video/99'] and
          a5['status'] == 'error' and a5['code'] == 'sinaudio' and not any('evil' in u for u, _ in vistos4) and a6['status'] == 'error' and 'Video not available' in a6['detalle'] and
          g4.audio_kind(b'<html>' + b'x' * 50) == '' and g4.tt_audio_ok('https://v16.tiktokcdn.com/a') and not g4.tt_audio_ok('http://v16.tiktokcdn.com/a') and not g4.tt_audio_ok('https://tiktokcdn.com.evil.com/a'))
print('  audio: directo', a1.get('via'), a1.get('ext'), '| caducado → ficha del vídeo:', a2.get('via'), a2.get('ext'), '| sin dirección → sonido del vídeo:', a3.get('via'), '| YouTube:', a4.get('via'), '| de fuera de TikTok:', a5.get('code'), '| vídeo que falla:', a6.get('code'))
viejo_mp3 = os.path.join(g4.MUS, 'a_viejo.mp3'); open(viejo_mp3, 'wb').write(MP3); os.utime(viejo_mp3, (now - 3 * 86400, now - 3 * 86400)); g4.musica_clean()
ok.append(not os.path.exists(viejo_mp3) and os.path.exists(os.path.join(g4.BASE, a1['file'])))
print('  los audios de hace días se borran solos:', not os.path.exists(viejo_mp3))
# la petición entra por la misma cola que las descargas
time.sleep = _real_sleep
threading.Thread(target=g4.downloads_loop, daemon=True).start()
json.dump({'kind': 'musica', 'modo': 'buscar', 'q': 'la morocha'}, open(os.path.join(g4.DL, 'req', 'cola1.json'), 'w'))
for _ in range(60):
    _real_sleep(0.1)
    try:
        c1 = json.load(open(os.path.join(g4.DL, 'out', 'cola1.json'), encoding='utf-8'))
        if c1.get('status') == 'done': break
    except Exception: c1 = {}
ok.append(c1.get('status') == 'done' and c1.get('n') == 1 and json.load(open(os.path.join(g4.DL, 'vivo.json')))['v'] >= 45)
print('  por la cola de descargas:', c1.get('status'), c1.get('n'), '| versión del grabador:', g4.GRABADOR_VERSION)

# 10) Catálogo → música: al leer una cuenta, cada vídeo de TikTok trae su sonido (número, título, autor, portada, audio)
son = g4.sonido_de({'cortex_sonido': {'id': 7111, 'title': 'La Morocha', 'artist': 'Luck Ra', 'cover': '//p16.tiktokcdn.com/m.jpeg', 'audio': 'https://sf16.tiktokcdn.com/m.mp3', 'orig': False, 'dur': '58'}})
son_o = g4.sonido_de({'cortex_sonido': {'id': '7222', 'title': 'sonido original - clipero', 'artist': 'clipero', 'audio': 'javascript:alert(1)', 'cover': 'http://x/y.jpg'}})
son_v = g4.sonido_de({'track': 'original sound', 'artists': ['pepe', 'ana']})
ok.append(son == {'id': '7111', 'title': 'La Morocha', 'artist': 'Luck Ra', 'cover': 'https://p16.tiktokcdn.com/m.jpeg', 'audio': 'https://sf16.tiktokcdn.com/m.mp3', 'orig': False, 'dur': 58})
ok.append(son_o['orig'] is True and son_o['audio'] == '' and son_o['cover'] == '' and son_v == {'id': '', 'title': 'original sound', 'artist': 'pepe, ana', 'cover': '', 'audio': '', 'orig': True, 'dur': 0} and g4.sonido_de({'title': 'sin sonido'}) is None)
print('10 sonido de un vídeo:', son['id'], son['title'], '| «sonido original» marcado y direcciones raras fuera:', son_o['orig'], repr(son_o['audio']), '| yt-dlp a secas (solo nombre):', son_v['title'], son_v['artist'])
# el añadido a yt-dlp: con el yt-dlp de verdad (si está instalado), el dato del sonido sale de lo que manda TikTok; y sin TikTok delante, yt-dlp arranca igual
cmd = g4.ytdlp_cmd()
ok.append(len(cmd) == 2 and cmd[1].endswith('ytdlp_sonido.py') and open(cmd[1], encoding='utf-8').read() == g4.YTDLP_SONIDO)
try:
    import yt_dlp
    from yt_dlp.extractor import tiktok as _tk
    exec(compile(g4.YTDLP_SONIDO, 'ytdlp_sonido.py', 'exec'), {'__name__': 'prueba'})
    ie = _tk.TikTokIE(yt_dlp.YoutubeDL({'quiet': True}))
    aweme = {'id': '1', 'desc': 'hola', 'createTime': 1700000000, 'author': {'uniqueId': 'clipero', 'nickname': 'C'}, 'stats': {'playCount': 5}, 'video': {'duration': 10},
             'music': {'id': '7111', 'title': 'La Morocha', 'authorName': 'Luck Ra', 'playUrl': 'https://sf16.tiktokcdn.com/m.mp3', 'coverMedium': 'https://p16.tiktokcdn.com/m.jpeg', 'duration': 58, 'original': False}}
    inf = ie._parse_aweme_video_web(aweme, 'https://www.tiktok.com/@clipero/video/1', '1', extract_flat=True)
    inf2 = ie._parse_aweme_video_web(dict(aweme, music=None), 'https://www.tiktok.com/@clipero/video/1', '1', extract_flat=True)
    import subprocess
    ver = subprocess.run(cmd + ['--version'], capture_output=True, text=True, timeout=60)
    ok.append(g4.sonido_de(inf) == son and inf.get('track') == 'La Morocha' and 'cortex_sonido' not in inf2 and ver.returncode == 0 and ver.stdout.strip() == yt_dlp.version.__version__)
    print('  con yt-dlp %s: el sonido sale de lo que manda TikTok:' % yt_dlp.version.__version__, g4.sonido_de(inf)['id'], '| vídeo sin sonido no rompe:', 'cortex_sonido' not in inf2, '| yt-dlp arranca con el añadido:', ver.stdout.strip())
except ImportError:
    print('  (yt-dlp no está instalado aquí: la prueba con el yt-dlp de verdad no se pasa)')
# leer una cuenta entera con un yt-dlp de mentira: cada vídeo sale con su sonido en «mu»; los de YouTube, sin él
falso = os.path.join(G, 'ytdlp_falso.py')
open(falso, 'w', encoding='utf-8').write("""import json, sys
u = sys.argv[-1]
if 'youtube' in u:
    print(json.dumps({'id': 'y1', 'webpage_url': 'https://www.youtube.com/shorts/y1', 'view_count': 9, 'track': 'No cuenta', 'channel': 'canal'}))
else:
    print(json.dumps({'id': '1', 'webpage_url': 'https://www.tiktok.com/@clipero/video/1', 'view_count': 5000, 'timestamp': 1700000000, 'track': 'La Morocha', 'cortex_sonido': {'id': '7111', 'title': 'La Morocha', 'artist': 'Luck Ra', 'audio': 'https://sf16.tiktokcdn.com/m.mp3', 'cover': 'https://p16.tiktokcdn.com/m.jpeg', 'dur': 58}}))
    print(json.dumps({'id': '2', 'webpage_url': 'https://www.tiktok.com/@clipero/video/2', 'view_count': 70, 'track': 'sonido original - clipero', 'artists': ['clipero']}))
    print(json.dumps({'id': '3', 'webpage_url': 'https://www.tiktok.com/@clipero/video/3', 'view_count': 1}))
""")
g4.ytdlp_cmd = lambda: [sys.executable, falso]
g4.perfil_one('pf1', {'kind': 'perfil', 'accounts': ['clipero', 'https://www.youtube.com/@canal/shorts'], 'max': 30})
pf = json.load(open(os.path.join(g4.DL, 'out', 'pf1.json'), encoding='utf-8'))
pfi = {x['id']: x for x in (json.loads(l) for l in open(os.path.join(g4.BASE, pf['file']), encoding='utf-8'))}
ok.append(pf['status'] == 'done' and pf['n'] == 4 and pfi['1']['mu']['id'] == '7111' and pfi['1']['mu']['audio'].endswith('m.mp3') and pfi['1']['views'] == 5000 and pfi['2']['mu'] == {'id': '', 'title': 'sonido original - clipero', 'artist': 'clipero', 'cover': '', 'audio': '', 'orig': True, 'dur': 0} and 'mu' not in pfi['3'] and 'mu' not in pfi['y1'])
print('  leer una cuenta:', pf['status'], pf['n'], 'vídeos | sonido del 1:', pfi['1'].get('mu', {}).get('id'), '| del 2 (solo nombre):', pfi['2'].get('mu', {}).get('title'), '| sin sonido:', 'mu' not in pfi['3'], '| YouTube sin sonido:', 'mu' not in pfi['y1'])

# 11) El directo sigue en marcha: Kick no deja bajar lo ya emitido → se dice tal cual («endirecto») y, si Kick da la lista del directo en curso, se corta de ahí
g2.orig_vods = lambda slug, ts: []
g2.orig_live = lambda slug, ts: {'start': T0 - 600} if slug in ('envivo', 'westcol') else None
e1 = orig('e1', {'clip': 'descargas/clipper.mp4', 'slug': 'envivo', 'ts': T0 + 200})          # en directo, sin grabar y sin directo guardado
e2 = orig('e2', {'clip': 'descargas/ajeno.mp4', 'slug': 'westcol', 'ts': T0 + 600})           # en directo y grabado en parte, pero ese trozo no está
e3 = orig('e3', {'clip': 'descargas/clipper.mp4', 'slug': 'westcol', 'ts': T0 + 600})         # en directo y el trozo SÍ está grabado: se abre al momento
ok.append((e1.get('code'), e1.get('plat'), e1.get('grabado'), e1.get('grabando')) == ('endirecto', 'kick', 0, False) and e1.get('inicio') == T0 - 600 and
          e2.get('code') == 'endirecto' and abs(e2.get('grabado') - T0) < 1 and e3.get('status') == 'done' and e3.get('donde') == 'pc')
print('11 directo en marcha y sin grabar:', e1.get('code'), '|', e1.get('error'), '| grabado solo en parte:', e2.get('code'), '| si el trozo está grabado se abre ya:', e3.get('status'), e3.get('donde'))
# una lista HLS sin terminar (como la de un directo en curso): ffmpeg no sabe saltar dentro, así que se bajan solo los trozos del tramo
hd = os.path.join(G, 'hls'); os.makedirs(hd)
ff('-i', directo, '-c', 'copy', '-f', 'hls', '-hls_time', '4', '-hls_list_size', '0', '-hls_playlist_type', 'event', os.path.join(hd, 'v.m3u8'))
viva = os.path.join(hd, 'viva.m3u8'); open(viva, 'w').write(''.join(l for l in open(os.path.join(hd, 'v.m3u8')) if 'ENDLIST' not in l))
sl = g2.hls_slice(viva, 130, 152)
trozo = os.path.join(g2.DL, 'hls_t.mp4'); okp = g2.hls_piece(viva, 130, 152, ['-c', 'copy'], trozo)
ok.append(bool(sl) and sl[0] <= 130 < sl[0] + 6 and 5 <= len(sl[2]) <= 8 and okp and 20 < dur_of(trozo) < 25 and g2.hls_slice(viva, 900, 950) is None and not [x for x in os.listdir(g2.DL) if x.startswith('hls_') and os.path.isdir(os.path.join(g2.DL, x))])
print('  lista sin terminar: trozos del tramo 130–152:', sl and len(sl[2]), '| desde el segundo', sl and sl[0], '| vídeo de', round(dur_of(trozo), 1), 's | más allá del final:', g2.hls_slice(viva, 900, 950))
VIVO = {'plat': 'kick', 'id': 'vivo1', 'url': 'https://kick.com/envivo/videos/vivo1', 'src': viva, 'start': T0, 'dur': 240.0, 'live': True, 'title': 'EN CURSO'}
g2.orig_vods = lambda slug, ts: [dict(VIVO)] if slug == 'envivo' else []
e4 = orig('e4', {'clip': 'descargas/clipper.mp4', 'slug': 'envivo', 'ts': T0 + 200})
e5 = orig('e5', {'clip': 'descargas/ajeno.mp4', 'slug': 'envivo', 'ts': T0 + 200})            # se ha podido escuchar el directo en curso y no está: no se queda esperando
f4 = os.path.join(g2.BASE, e4.get('file', 'x'))
ok.append(e4.get('status') == 'done' and e4['donde'] == 'vod' and abs(e4['en'] - 130) < 1.5 and abs(e4['offset'] - 30) < 1.5 and 75 < dur_of(f4) < 95 and e5.get('code') == 'nomomento')
print('  si Kick da la lista del directo en curso: se corta de ahí sin esperar:', e4.get('status'), e4.get('donde'), '| segundo:', e4.get('en'), '| trozo de', round(dur_of(f4)) if os.path.exists(f4) else None, 's | clip ajeno:', e5.get('code'))
# Kick ya no da la dirección en el listado: se prueba por otras vías y se recuerda la que funciona
g5 = importlib.util.module_from_spec(spec3); spec3.loader.exec_module(g5)
LISTA = [{'id': 1, 'start_time': '2026-12-09 20:00:00', 'duration': 3600000, 'source': None, 'session_title': 'terminado', 'video': {'uuid': 'u-fin'}},
         {'id': 2, 'start_time': '2026-12-10 20:00:00', 'duration': 0, 'source': '', 'is_live': True, 'session_title': 'en curso', 'video': {'uuid': 'u-vivo'}}]
g5.http_json = lambda url, timeout=20: LISTA if url.endswith('/channels/westcol/videos') else None
posts = []
def post_fake(url, body, timeout=20):
    posts.append(url)
    return (200, {'playback_url': {'vod': 'https://stream.kick.com/fin/master.m3u8'}}) if 'u-fin' in url else (404, {'data': {'type': 'not_found'}})
g5.http_post_json = post_fake; g5.ytdlp_stop = lambda *a, **k: (1, '', 'ERROR')
tsy = g5.iso_ts('2026-12-10 22:00:00')
kv5 = g5.orig_vods('westcol', tsy)
ok.append([(v['id'], v['src'], v['live']) for v in kv5] == [('u-fin', 'https://stream.kick.com/fin/master.m3u8', False)] and g5._KICK_VIA[0] == 'playback' and posts[0].endswith('/api/v1/stream/u-vivo/playback'))
print('  Kick sin dirección en el listado:', [(v['id'], v['src'][-22:]) for v in kv5], '| vía que funciona:', g5._KICK_VIA[0], '| el directo en curso sin lista no cuenta como guardado:', all(v['id'] != 'u-vivo' for v in kv5))

# 12) Grabación automática de los streamers del Catálogo: vigilar, grabar solo, no duplicar, borrar por horas y por tope de GB
g6 = importlib.util.module_from_spec(spec3); spec3.loader.exec_module(g6)
os.makedirs(g6.DL, exist_ok=True)
def cfg6(**cat): json.dump({'canales': [{'kick': 'ibai2', 'client': 'x'}], 'catalogo': cat}, open(g6.CFG, 'w'))
mast = '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=8500000,RESOLUTION=1920x1080,VIDEO="1080p60"\na/1080.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=3300000,RESOLUTION=1280x720,VIDEO="720p60"\na/720.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=1400000,RESOLUTION=852x480\na/480.m3u8\n'
al = g6.m3u8_alturas('https://ivs.test/m.m3u8', mast)
ok.append(g6.pick_height(al)[2] == 'https://ivs.test/a/720.m3u8' and g6.pick_height(al, 480)[0] == 480 and g6.pick_height([(1080, 60, 'x'), (936, 60, 'y')])[2] == 'y' and g6.pick_height([(720, 60, 'a'), (720, 30, 'b')])[2] == 'b' and g6.pick_height([]) is None)
print('12 calidad: de 1080/720/480 se graba a', g6.pick_height(al)[0], '| si solo hay más altas, la más baja:', g6.pick_height([(1080, 60, 'x'), (936, 60, 'y')])[0])
corto = os.path.join(G, 'corto.mp4')
ff('-f', 'lavfi', '-i', 'testsrc2=s=160x90:r=10:d=7', '-f', 'lavfi', '-i', 'sine=f=300:d=7', '-c:v', 'libx264', '-preset', 'ultrafast', '-g', '10', '-c:a', 'aac', '-shortest', corto)
g6.SEGLEN, g6.AUTO_POLL = '2', 0.3
vivos, miradas, dados = {'kickero', 'tw.ibai', 'ibai2', 'uno', 'dos', 'tres'}, [], []
g6.live_now = lambda slug: (miradas.append(slug), slug in vivos)[1]
def url_falsa(slug, bad=()):
    dados.append(slug)
    return (corto, 'prueba') if dados.count(slug) == 1 else (None, '')
g6.auto_stream_url = url_falsa
st6 = {}
cfg6(grabar=False, canales=['kickero']); g6.auto_tick(st6)
apagado = not g6.AUTOS and not miradas
cfg6(grabar=True, canales=['kickero', 'https://kick.com/Kickero', 'ibai2', 'dormido'], horas=24, gb=40); g6.auto_tick(st6)
for _ in range(60):
    _real_sleep(0.1)
    if 'kickero' in g6.AUTOS and len(g6.AUTOS['kickero'].segs) >= 3: break
r6 = g6.AUTOS.get('kickero'); d6 = r6.dir if r6 else ''
loc6 = g6.orig_locals('kickero', time.time())
ok.append(apagado and list(g6.AUTOS) == ['kickero'] and miradas == ['kickero', 'dormido'] and len(r6.segs) >= 3 and os.path.exists(os.path.join(d6, 'auto.json')) and not os.path.exists(os.path.join(d6, 'status.json')) and
          len(loc6) == 1 and loc6[0][0] == d6 and len(loc6[0][1]) >= 3 and all(1.5 < s['t1'] - s['t0'] < 3 for s in loc6[0][1][:2]))
print('  apagado no vigila:', apagado, '| encendido: mira a', miradas, '(el que ya grabas tú, «ibai2», ni se mira) | graba solo a', list(g6.AUTOS), '| trozos:', r6 and len(r6.segs), '| «Editar del directo» los encuentra:', len(loc6) == 1)
n_mir = len(miradas); g6.auto_tick(st6)
est6 = json.load(open(os.path.join(g6.DL, 'auto.json')))
ok.append(len(miradas) == n_mir and len(g6.AUTOS) == 1 and est6['on'] and [x['slug'] for x in est6['rec']] == ['kickero'])
print('  otra pasada enseguida: no vuelve a preguntar ni duplica:', len(miradas) == n_mir, '| lo que ve Cortex:', [x['slug'] for x in est6['rec']])
# el grabador se reinicia a mitad del directo: sigue en la misma carpeta (y la grabación normal nunca se mete en ella)
r6.stop(); g6.AUTOS.clear(); dados.clear()
r6b = g6.AutoRec('kickero'); _real_sleep(0.2)
class S6(g6.Session):
    def __init__(self): pass
ok.append(r6b.dir == d6 and len(r6b.segs) >= 3 and r6b.run_base >= 1 and S6.recent_dir(type('F', (S6,), {'slug': 'kickero'})()) is None)
print('  reinicio: misma carpeta:', r6b.dir == d6, '| la grabación normal no la toma como suya:', S6.recent_dir(type('F', (S6,), {'slug': 'kickero'})()) is None)
r6b.stop()
# no duplicar: si empiezas a grabarlo tú desde «En directo», la automática se para; y como mucho 3 a la vez
g6.AUTOS['kickero'] = r6b; r6b.alive = True
g6.SESSIONS['kickero'] = type('Ses', (), {'alive': True, 'dir': os.path.join(g6.DIRS, 'kickero_20261211_1000')})()
g6.auto_tick(st6)
dup = 'kickero' not in g6.AUTOS and not r6b.alive
g6.SESSIONS.clear(); dados.clear(); st6.clear()
class Quieta(g6.AutoRec):
    def __init__(self, slug): self.slug, self.alive, self.t0, self.segs, self.via, self.proc, self.dir = slug, True, time.time(), [], '', None, os.path.join(g6.DIRS, slug + '_20261211_1200')
    def stop(self): self.alive = False
real_rec = g6.AutoRec; g6.AutoRec = Quieta
cfg6(grabar=True, canales=['uno', 'dos', 'tres', 'tw.ibai']); g6.auto_tick(st6)
tres = sorted(g6.AUTOS) == ['dos', 'tres', 'uno']
cfg6(grabar=True, canales=['uno', 'tw.ibai']); st6['next'] = {}; g6.auto_tick(st6)       # «dos» y «tres» ya no salen en el Catálogo: se dejan y entra el siguiente
fuera = sorted(g6.AUTOS) == ['tw.ibai', 'uno']
cfg6(grabar=False, canales=['uno', 'tw.ibai']); g6.auto_tick(st6)
ok.append(dup and tres and fuera and not g6.AUTOS)
print('  si lo grabas tú, la automática se para:', dup, '| tres a la vez como mucho:', tres, '| el que sale del Catálogo se deja:', fuera, '| al apagarlo se paran todas:', not g6.AUTOS)
g6.AutoRec = real_rec
# borrado: lo de hace más de N horas y, si pasa del tope, lo más viejo; las grabaciones normales no se tocan nunca
def carpeta(name, auto, edades_h, mb=1):
    d = os.path.join(g6.DIRS, name); os.makedirs(os.path.join(d, 'seg'), exist_ok=True)
    if auto: json.dump({'auto': True, 'slug': name[:-14], 'updated': 0}, open(os.path.join(d, 'auto.json'), 'w'))
    else: json.dump({'slug': name[:-14], 'updated': 0}, open(os.path.join(d, 'status.json'), 'w'))
    for i, h in enumerate(edades_h):
        p = os.path.join(d, 'seg', 'r1_%05d.mp4' % i); open(p, 'wb').write(b'x' * int(mb * 1e6)); os.utime(p, (time.time() - h * 3600, time.time() - h * 3600))
    return d
shutil.rmtree(d6, ignore_errors=True)
a1 = carpeta('zeta_20261209_1000', True, [50, 49])            # entera de hace dos días
a2 = carpeta('zeta_20261210_2000', True, [30, 20, 10, 1])     # a caballo de las 24 h
mia = carpeta('zeta_20261208_0900', False, [80, 70, 60])      # una grabación tuya, más vieja que todas
queda = g6.auto_clean(24, 40)
seg = lambda d: sorted(os.listdir(os.path.join(d, 'seg'))) if os.path.isdir(os.path.join(d, 'seg')) else None
por_horas = seg(a1) is None and not os.path.exists(a1) and seg(a2) == ['r1_00001.mp4', 'r1_00002.mp4', 'r1_00003.mp4'] and len(seg(mia)) == 3 and abs(queda - 3e6) < 10
queda2 = g6.auto_clean(24, 0.0021)                            # tope de 2,1 MB: sobra uno, se va el más viejo
ok.append(por_horas and seg(a2) == ['r1_00002.mp4', 'r1_00003.mp4'] and len(seg(mia)) == 3 and abs(queda2 - 2e6) < 10)
print('  borrado por horas (24 h):', por_horas, '| por tope de GB: quedan', seg(a2), '| tu grabación normal, intacta:', len(seg(mia)) == 3)
c6 = g6.auto_cfg()
ok.append(c6['slugs'] == ['uno', 'tw.ibai'] and c6['horas'] == 24 and c6['gb'] == 40 and c6['normal'] == {'ibai2'} and g6.GRABADOR_VERSION >= 47)
for r in list(g6.AUTOS.values()): r.stop()

# 12) Estadísticas de una cuenta de TikTok (como Social Blade): se lee con un yt-dlp de mentira
ok.append(g4.stats_cuenta('@Clipero.TV') == 'clipero.tv' and g4.stats_cuenta('https://www.tiktok.com/@Clipero_1?lang=es') == 'clipero_1' and g4.stats_cuenta('clipero') == 'clipero'
          and g4.stats_cuenta('https://www.youtube.com/@canal') is None and g4.stats_cuenta('dos palabras') is None and g4.stats_cuenta('') is None)
falso2 = os.path.join(G, 'ytdlp_stats.py')
open(falso2, 'w', encoding='utf-8').write("""import json, sys, os, time
u = sys.argv[-1]; acc = u.rsplit('@', 1)[-1]; now = int(time.time())
open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'args_' + acc + '.txt'), 'a').write(' '.join(sys.argv[1:]) + chr(10))
def cuenta(**k):
    f = os.environ.get('CORTEX_CUENTA')
    if f: json.dump(k, open(f, 'w'))
if acc == 'privada':
    cuenta(statusCode=10222); sys.stderr.write("ERROR: [tiktok:user] privada: This user's account is private. Log into an account that has access" + chr(10)); sys.exit(1)
if acc == 'fantasma':
    cuenta(statusCode=10221); sys.stderr.write('ERROR: [tiktok:user] fantasma: Unable to extract secondary user ID' + chr(10)); sys.exit(1)
if acc == 'bloqueada':
    sys.stderr.write('ERROR: [tiktok:user] bloqueada: Unable to extract secondary user ID' + chr(10)); sys.exit(1)
if acc == 'vacia':
    cuenta(user='vacia', nick='Vacía', followers=12, videos=0, hearts=0, statusCode=0); sys.stderr.write('ERROR: [tiktok:user] vacia: This account does not have any videos posted' + chr(10)); sys.exit(1)
if acc == 'lenta':
    time.sleep(60)
if acc == 'pocos':
    for i in range(3):
        print(json.dumps({'id': 'p%d' % i, 'url': 'https://www.tiktok.com/@pocos/video/90%d' % i, 'timestamp': now - i * 86400, 'view_count': 100, 'channel': 'Pocos',
                          'cortex_autor': {'user': 'pocos', 'nick': 'Pocos', 'followers': 77, 'hearts': 900, 'videos': 3, 'avatar': 'http://sin-https/x.jpg'}}), flush=True)
    sys.exit(0)
if acc == 'clipero':
    cuenta(user='clipero', nick='El Clipero', avatar='//p16.tiktokcdn.com/a.jpeg', verified=True, followers='48213', following=10, hearts='1903442', videos=412, bio='clips', statusCode=0)
    # un fijado de hace un año primero (no debe cortar la lectura) y luego uno cada 12 horas hacia atrás, hasta 100 días
    print(json.dumps({'id': '9000', 'url': 'https://www.tiktok.com/@clipero/video/9000', 'timestamp': now - 365 * 86400, 'view_count': 5000000, 'like_count': 1, 'duration': 30}), flush=True)
    for i in range(200):
        print(json.dumps({'id': str(1000 + i), 'url': 'https://www.tiktok.com/@clipero/video/%d' % (1000 + i), 'timestamp': now - 3600 - i * 43200, 'view_count': 1000 + i, 'like_count': 100, 'comment_count': 5,
                          'repost_count': 7, 'save_count': 3, 'duration': 21, 'description': 'vídeo %d' % i, 'thumbnails': [{'id': 'dynamicCover', 'url': 'https://p16.tiktokcdn.com/d%d.webp' % i}, {'id': 'cover', 'url': '//p16.tiktokcdn.com/c%d.jpeg' % i}],
                          'track': 'La Morocha', 'cortex_sonido': {'id': '7111', 'title': 'La Morocha', 'artist': 'Luck Ra', 'audio': 'https://sf16.tiktokcdn.com/m.mp3'}}), flush=True)
        time.sleep(0.005)
""")
g4.ytdlp_cmd = lambda: [sys.executable, falso2]
def stats(rid, q):
    g4.stats_one(rid, dict(q, kind='stats'))
    o = json.load(open(os.path.join(g4.DL, 'out', rid + '.json'), encoding='utf-8'))
    o['vids'] = [json.loads(l) for l in open(os.path.join(g4.BASE, o['file']), encoding='utf-8')] if o.get('file') else []
    return o
s1 = stats('st1', {'account': 'https://www.tiktok.com/@Clipero', 'dias': 30})
v1 = s1['vids']; args1 = open(os.path.join(G, 'args_clipero.txt')).read().splitlines()
ok.append(s1['status'] == 'done' and s1['completo'] is True and s1['dias'] == 30 and 121 <= s1['n'] <= 135 and v1[0]['id'] == '1000' and v1[-1]['id'] == '9000'
          and s1['cuenta'] == {'user': 'clipero', 'nick': 'El Clipero', 'avatar': 'https://p16.tiktokcdn.com/a.jpeg', 'verified': True, 'bio': 'clips', 'followers': 48213, 'following': 10, 'hearts': 1903442, 'videos': 412})
ok.append(v1[0] == {'id': '1000', 'url': 'https://www.tiktok.com/@clipero/video/1000', 'ts': v1[0]['ts'], 'views': 1000, 'likes': 100, 'comments': 5, 'shares': 7, 'saves': 3, 'dur': 21, 'desc': 'vídeo 0',
                    'thumb': 'https://p16.tiktokcdn.com/c0.jpeg', 'mu': {'id': '7111', 'title': 'La Morocha', 'artist': 'Luck Ra', 'orig': False}})
ok.append(len(args1) == 1 and '--flat-playlist' in args1[0] and '--lazy-playlist' in args1[0] and '--impersonate chrome' in args1[0] and 'cookies' not in args1[0] and args1[0].endswith('https://www.tiktok.com/@clipero'))
print('12 estadísticas de una cuenta:', s1['status'], s1['n'], 'vídeos (60 días y unos pocos más; el fijado viejo no corta la lectura) | cuenta:', s1['cuenta']['nick'], s1['cuenta']['followers'], 'seguidores, verificada:', s1['cuenta']['verified'], '| solo la lista, sin cookies:', '--flat-playlist' in args1[0])
s2 = stats('st2', {'account': '@privada'}); s3 = stats('st3', {'account': 'fantasma'}); s4 = stats('st4', {'account': 'vacia'}); s5 = stats('st5', {'account': 'https://www.youtube.com/@canal'})
t0 = time.time(); s6 = stats('st6', {'account': 'lenta', 'segundos': 5}); t6 = time.time() - t0
s7 = stats('st7', {'account': 'bloqueada'}); s8 = stats('st8', {'account': 'pocos'}); s9 = stats('st9', {'account': 'clipero', 'max': 40})
ok.append((s2['error'], s3['error'], s5['error'], s6['error'], s7['error']) == ('privada', 'noexiste', 'cuenta', 'tarde', 'noleo') and all(s['status'] == 'error' and len(s['txt']) > 20 for s in (s2, s3, s5, s6, s7)) and t6 < 20)
ok.append(len(open(os.path.join(G, 'args_privada.txt')).read().splitlines()) == 1 and len(open(os.path.join(G, 'args_bloqueada.txt')).read().splitlines()) == 2)
ok.append(s4['status'] == 'done' and s4['n'] == 0 and s4['cuenta']['followers'] == 12 and s4['cuenta']['nick'] == 'Vacía')
ok.append(s8['status'] == 'done' and s8['n'] == 3 and s8['completo'] is True and s8['cuenta']['followers'] == 77 and s8['cuenta']['hearts'] == 900 and s8['cuenta']['avatar'] == '' and s8['vids'][0]['views'] == 100 and s8['vids'][0]['likes'] is None)
ok.append(s9['status'] == 'done' and s9['completo'] is True and not [f for f in os.listdir(os.path.join(g4.DL, 'perfiles')) if f.endswith(('.cuenta.json', '.err.txt'))])
print('  errores claros: privada →', s2['error'], '| no existe →', s3['error'], '| no es de TikTok →', s5['error'], '| TikTok tarda (límite 5 s, cortado en %.0f s) →' % t6, s6['error'], '| bloqueada →', s7['error'], '(se prueba 2 veces)')
print('  cuenta sin vídeos:', s4['status'], s4['n'], '| datos de la cuenta desde los vídeos si no hay perfil:', s8['cuenta']['followers'], '| lo que no viene se queda vacío:', s8['vids'][0]['likes'])
# con el yt-dlp de verdad: el añadido saca los datos de la cuenta de lo que manda TikTok (del vídeo y de la página del perfil)
try:
    import yt_dlp
    from yt_dlp.extractor import tiktok as _tk2
    exec(compile(g4.YTDLP_SONIDO, 'ytdlp_sonido.py', 'exec'), {'__name__': 'prueba'})
    ie2 = _tk2.TikTokIE(yt_dlp.YoutubeDL({'quiet': True}))
    aw = {'id': '1', 'desc': 'hola', 'createTime': 1700000000, 'author': {'uniqueId': 'clipero', 'nickname': 'El Clipero', 'verified': True, 'avatarMedium': 'https://p16.tiktokcdn.com/a.jpeg', 'signature': 'clips'},
          'authorStats': {'followerCount': 48213, 'heartCount': 1903442, 'videoCount': 412, 'followingCount': 10}, 'stats': {'playCount': 5, 'diggCount': 2, 'shareCount': 1, 'commentCount': 4, 'collectCount': 3}, 'video': {'duration': 10, 'cover': 'https://p16.tiktokcdn.com/c.jpeg'}}
    inf3 = ie2._parse_aweme_video_web(aw, 'https://www.tiktok.com/@clipero/video/1', '1', extract_flat=True)
    cfile = os.path.join(G, 'cuenta_real.json'); os.environ['CORTEX_CUENTA'] = cfile
    pag = '<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application/json">%s</script>' % json.dumps({'__DEFAULT_SCOPE__': {'webapp.user-detail': {'statusCode': 0, 'userInfo': {
        'user': {'uniqueId': 'clipero', 'nickname': 'El Clipero', 'verified': True, 'avatarLarger': 'https://p16.tiktokcdn.com/g.jpeg', 'secUid': 'x'}, 'stats': {'followerCount': 48213, 'heartCount': 1903442, 'videoCount': 412, 'heart': 1903442}, 'statsV2': {'followerCount': '48213', 'heartCount': '3000000000', 'videoCount': '412'}}}}})
    ud = ie2._get_universal_data(pag, 'clipero'); del os.environ['CORTEX_CUENTA']
    cr = json.load(open(cfile)); rv = g4.stats_video(inf3, 'clipero'); dc = g4.stats_datos_cuenta('clipero', cr, inf3.get('cortex_autor'), inf3)
    ok.append(inf3['cortex_autor']['followers'] == 48213 and inf3['cortex_autor']['verified'] is True and 'webapp.user-detail' in ud and cr['statusCode'] == 0 and cr['hearts'] == 3000000000
              and rv['views'] == 5 and rv['likes'] == 2 and rv['shares'] == 1 and rv['comments'] == 4 and rv['saves'] == 3 and rv['thumb'].endswith('c.jpeg') and rv['ts'] == 1700000000
              and dc == {'user': 'clipero', 'nick': 'El Clipero', 'avatar': 'https://p16.tiktokcdn.com/g.jpeg', 'verified': True, 'bio': 'clips', 'followers': 48213, 'following': 10, 'hearts': 3000000000, 'videos': 412})
    print('  con yt-dlp de verdad: seguidores y verificado salen de lo que manda TikTok:', inf3['cortex_autor']['followers'], inf3['cortex_autor']['verified'], '| me gusta totales de la página del perfil:', cr['hearts'], '| vistas, me gusta, compartidos, comentarios, guardados:', rv['views'], rv['likes'], rv['shares'], rv['comments'], rv['saves'])
except ImportError:
    print('  (yt-dlp no está instalado aquí: la prueba con el yt-dlp de verdad no se pasa)')

g4.write_json = lambda *a, **k: None
shutil.rmtree(G, ignore_errors=True)
print('  %d bien, %d mal' % (sum(ok), len(ok) - sum(ok)))
sys.exit(0 if all(ok) else 1)
