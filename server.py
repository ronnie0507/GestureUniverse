"""Orbit local web service. Standard library only, Python 3.11+."""
import json, sqlite3, threading, webbrowser, urllib.request, sys, os, shutil, subprocess
from contextlib import closing
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

ROOT=Path(__file__).resolve().parent
CACHE=ROOT/'assets'
CACHE.mkdir(exist_ok=True)
BASE='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/'
ASSETS={'three.module.js':'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js',
        'vision_bundle.mjs':BASE+'vision_bundle.mjs',
        'hand_landmarker.task':'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'}
for suffix in ['internal','nosimd_internal']:
    for ext in ['js','wasm']:
        key='wasm/vision_wasm_'+suffix+'.'+ext
        ASSETS[key]=BASE+key
locks={k:threading.Lock() for k in ASSETS}
def asset(k):
    file=CACHE/k
    with locks[k]:
        if not file.exists():
            file.parent.mkdir(exist_ok=True,parents=True)
            urls=[ASSETS[k]]
            if 'cdn.jsdelivr.net/npm/' in urls[0]:
                urls.append(urls[0].replace('cdn.jsdelivr.net/npm/','unpkg.com/'))
            for url in urls:
                try:
                    with urllib.request.urlopen(url,timeout=35) as res:
                        b=res.read(40000000)
                    if len(b)>500 and not b.lstrip().startswith(b'<'):break
                except OSError:
                    if url==urls[-1]:raise
            if len(b)<500 or b.lstrip().startswith(b'<') or len(b)>=40000000:
                raise ValueError('Invalid asset')
            if k.endswith('.wasm') and not b.startswith(b'\x00asm'):raise ValueError('Invalid WebAssembly')
            if k.endswith('.task') and b'PK' not in b[:8]:raise ValueError('Invalid model')
            temp=file.with_suffix(file.suffix+'.part')
            temp.write_bytes(b)
            temp.replace(file)
    return file.read_bytes()

def connect():
    db=sqlite3.connect(ROOT/'orbit.sqlite3',timeout=8)
    db.row_factory=sqlite3.Row
    return db
def initialize():
    with closing(connect()) as db,db:
        db.executescript((ROOT/'schema.sql').read_text(encoding='utf8'))
def log(obj):
    if not isinstance(obj,dict):raise ValueError
    name=obj.get('model')
    action=obj.get('gesture')
    labels=['Open palm','Fist','Point','Victory','Pinch','Left swipe','Right swipe','Spread']
    allowed={'Manual':labels+['Select','Reset'],'MLP':labels[:5],'LSTM':labels[5:],'CNN-LSTM':labels[5:],
             'Recorded CNN':['Open palm','Fist','Point','OK'],'Recorded LSTM':['Clockwise','Counterclockwise','Move right','Move left']}
    if name not in allowed or action not in allowed[name]:raise ValueError
    confidence=float(obj['confidence'])
    latency=float(obj['latency'])
    planet=obj['planet']
    if type(planet)!=int or not 0<=planet<=7 or not 0<=confidence<=1 or not 0<=latency<=60000:raise ValueError
    with closing(connect()) as db,db:
        db.execute('INSERT INTO events(model,gesture,confidence,latency_ms,planet) VALUES(?,?,?,?,?)',
                   (name,action,confidence,latency,planet))
def history():
    with closing(connect()) as db:
        return dict(count=db.execute('SELECT count(*) FROM events').fetchone()[0],
            recent=[dict(r) for r in db.execute('SELECT * FROM events ORDER BY id DESC LIMIT 30')])
class API(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(15)
    def valid(self):
        host='127.0.0.1:'+str(self.server.server_port)
        return self.headers.get('Host')==host and self.headers.get('Origin') in [None,'http://'+host]
    def reply(self,b,status=200,mime='application/json',cache=False):
        if not isinstance(b,bytes):b=json.dumps(b,allow_nan=False).encode()
        self.send_response(status)
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(b)))
        self.send_header('Cache-Control','max-age=86400' if cache else 'no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Permissions-Policy','camera=(self), microphone=()')
        self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'")
        self.end_headers()
        self.wfile.write(b)
    def do_GET(self):
        if not self.valid():return self.reply({},403)
        path=urlsplit(self.path).path[1:] or 'index.html'
        if path=='api/events':return self.reply(history())
        if path=='api/health':return self.reply({'status':'ok','models':['Recorded CNN','Recorded LSTM'],'database':'ready'})
        if path in ['index.html','style.css','app.js','trained.json','neural.js','view.js']:
            data=(ROOT/path).read_bytes()
        elif path in ASSETS:
            try:data=asset(path)
            except Exception as e:
                print('Asset unavailable',path,str(e))
                return self.reply({'error':'Asset unavailable. Connect to the internet and retry.'},502)
        else:return self.reply({},404)
        mime={'html':'text/html; charset=utf-8','css':'text/css','js':'text/javascript','mjs':'text/javascript',
              'wasm':'application/wasm','json':'application/json','task':'application/octet-stream'}
        self.reply(data,200,mime[path.split('.')[-1]],path in ASSETS)
    def do_POST(self):
        if not self.valid() or self.headers.get_content_type()!='application/json':return self.reply({},403)
        if self.path!='/api/events':return self.reply({},404)
        try:
            size=int(self.headers.get('Content-Length',0))
            if not 0<size<=2048:raise ValueError
            log(json.loads(self.rfile.read(size)))
            self.reply({'ok':True},201)
        except (ValueError,KeyError,TypeError,OverflowError):self.reply({'error':'Invalid event'},400)
        except sqlite3.Error:self.reply({'error':'Database busy'},503)
def db_test():
    # Run a real write in a transaction that is always rolled back.
    with closing(connect()) as db:
        db.execute('BEGIN')
        try:
            row=db.execute("INSERT INTO events(model,gesture,confidence,latency_ms,planet) VALUES('Manual','Reset',1,0,5)")
            if not db.execute('SELECT 1 FROM events WHERE id=?',(row.lastrowid,)).fetchone():
                raise RuntimeError('Database self-test failed')
        finally:
            db.rollback()

def check():
    initialize()
    db_test()
    with closing(connect()) as db:
        assert db.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
    nets=json.loads((ROOT/'trained.json').read_text())
    for key in ['Recorded CNN','Recorded LSTM']:
        assert sum(map(sum,nets[key]['cm']))==nets[key]['counts'][2]
    with closing(connect()) as db,db:
        for key,m in nets.items():
            metrics={k:v for k,v in m.items() if k!='weights'}
            db.execute("INSERT INTO model_runs(name,dataset,metrics_json) VALUES(?,?,?) ON CONFLICT(name) DO UPDATE SET dataset=excluded.dataset,metrics_json=excluded.metrics_json",(key,m['source'],json.dumps(metrics)))
    assert history()['count']>=0
    print('SQLite and model files verified.')
def open_browser(url):
    """Prefer Brave when installed; otherwise use the system browser."""
    if os.name=='nt':
        candidates=[shutil.which('brave.exe')]
        for key in ('LOCALAPPDATA','PROGRAMFILES','PROGRAMFILES(X86)'):
            folder=os.environ.get(key)
            if folder:
                candidates.append(str(Path(folder)/'BraveSoftware'/'Brave-Browser'/'Application'/'brave.exe'))
        for candidate in candidates:
            if candidate and Path(candidate).is_file():
                try:
                    subprocess.Popen([candidate,'--new-window','--start-maximized',url])
                    return
                except OSError:
                    pass
    webbrowser.open(url)
if __name__=='__main__':
    check()
    if '--check' in sys.argv:sys.exit()
    if '--cache' in sys.argv:
        for k in ASSETS:print(k,len(asset(k)))
        sys.exit()
    with ThreadingHTTPServer(('127.0.0.1',0),API) as server:
        url='http://127.0.0.1:'+str(server.server_port)
        print('Orbit is running at',url,'\nKeep this window open. Ctrl+C stops the server.',flush=True)
        params=[]
        if '--diagnose' in sys.argv:params.append('check')
        if '--camera' in sys.argv:params.append('camera=1')
        launch=url+('?'+'&'.join(params) if params else '')
        threading.Timer(.5,lambda:open_browser(launch)).start()
        try:server.serve_forever()
        except KeyboardInterrupt:pass
