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

shutil.rmtree(G, ignore_errors=True)
print('  %d bien, %d mal' % (sum(ok), len(ok) - sum(ok)))
sys.exit(0 if all(ok) else 1)
