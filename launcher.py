#!/usr/bin/env python3
"""Offline loopback web application; raw ALSA MIDI fallback, no external service."""
import glob,os,pathlib,threading,subprocess,sys,json,shutil,time,argparse,urllib.parse
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
ROOT=pathlib.Path(__file__).resolve().parent
class MidiParser:
 def __init__(self):self.status=0;self.data=[];self.sysex=False
 def feed(self,chunk):
  out=[]
  for b in chunk:
   if b>=248:continue
   if b==240:self.sysex=True;self.status=0;self.data=[];continue
   if b==247:self.sysex=False;continue
   if self.sysex:continue
   if b&128:self.status=b if b<240 else 0;self.data=[];continue
   if not self.status:continue
   self.data.append(b);size=1 if self.status&240 in (192,208) else 2
   if len(self.data)==size:out.append([self.status,*self.data]);self.data=[]
  return out
def device_name(path):
 name=pathlib.Path(path).name
 card=name.split('C')[-1].split('D')[0]
 try:
  label=pathlib.Path('/proc/asound/card'+card+'/id').read_text().strip()
  return f'ALSA {label} ({name})'
 except OSError:return 'ALSA '+name

class RawMidi:
 def __init__(self):self.devices={};self.events=[];self.lock=threading.Lock();self.stop=False;self.until=0
 def poll(self):
  while not self.stop:
   with self.lock:
    # Only hold ALSA handles while a fallback client is actively polling.
    paths=set(glob.glob('/dev/snd/midiC*D*')) if time.monotonic()<self.until else set()
    if not paths:self.events.clear()
    for p in set(self.devices)-paths:
     os.close(self.devices.pop(p)[0])
    for p in paths-set(self.devices):
     try:self.devices[p]=(os.open(p,os.O_RDONLY|os.O_NONBLOCK),MidiParser())
     except OSError:pass
    for p,(fd,parser) in list(self.devices.items()):
     try:
      data=os.read(fd,4096)
      for m in parser.feed(data):self.events.append({'device':p,'bytes':m})
     except BlockingIOError:pass
     except OSError:os.close(fd);self.devices.pop(p,None)
    self.events=self.events[-2048:]
   time.sleep(.012)
 def drain(self):
  with self.lock:
   now=time.monotonic()
   if now>=self.until:self.events.clear()
   self.until=now+0.5
   out={'devices':[{'id':p,'name':device_name(p)} for p in sorted(self.devices)],'events':self.events};self.events=[];return out
midi = RawMidi() if sys.platform.startswith('linux') else None
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*a,**kw):super().__init__(*a,directory=str(ROOT/'web'),**kw)
 def do_GET(self):
  path=urllib.parse.urlsplit(self.path).path
  if path=='/api/midi':
   payload=json.dumps(midi.drain() if midi else {'devices': [], 'events': []}).encode();self.send_response(200);self.send_header('Content-Type','application/json');self.send_header('Cache-Control','no-store');self.send_header('Content-Length',str(len(payload)));self.end_headers();self.wfile.write(payload);return
  if path.endswith(('/', '.html', '.mjs', '.css')):
   del self.headers['If-Modified-Since']
  super().do_GET()
 def end_headers(self):
  if midi and urllib.parse.urlsplit(self.path).path == '/course.json':
   self.send_header('X-Raw-Midi', 'alsa')
  # Avoid mixing cached markup and modules after changing branches.
  if urllib.parse.urlsplit(self.path).path.endswith(('/', '.html', '.mjs', '.css')):
   self.send_header('Cache-Control','no-store')
  self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; media-src 'self'; connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com; frame-ancestors 'none'");self.send_header('X-Content-Type-Options','nosniff');super().end_headers()
 def log_message(self,*args):pass
 def guess_type(self,path):return 'text/javascript' if str(path).endswith('.mjs') else super().guess_type(path)
def find_browser():
    if sys.platform == 'win32':
        for relative in (r'Microsoft\Edge\Application\msedge.exe',
                         r'Google\Chrome\Application\chrome.exe',
                         r'Chromium\Application\chrome.exe'):
            for key in ('ProgramFiles(x86)', 'ProgramW6432', 'ProgramFiles', 'LOCALAPPDATA'):
                if os.environ.get(key):
                    candidate = pathlib.Path(os.environ[key]) / relative
                    if candidate.is_file():
                        return str(candidate)
        names = ('msedge.exe', 'chrome.exe', 'chromium.exe')
    else:
        names = ('chromium', 'chromium-browser', 'google-chrome-stable')
    return next((path for name in names if (path := shutil.which(name))), None)


def profile_dir(browser):
    if sys.platform == 'win32':
        base = os.environ.get('LOCALAPPDATA') or pathlib.Path.home() / 'AppData' / 'Local'
        return pathlib.Path(base) / 'Piano Sight Reading' / pathlib.Path(browser).stem.lower()
    base = os.environ.get('XDG_DATA_HOME') or pathlib.Path.home() / '.local/share'
    return pathlib.Path(base) / 'piano-sight-reading' / 'chromium'


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--serve', action='store_true')
    parser.add_argument('--port', type=int, default=17643)
    args = parser.parse_args()
    if not args.serve:
        browser = find_browser()
        if not browser:
            sys.exit('Install Edge, Chrome or Chromium, or run with --serve.')
        profile = profile_dir(browser)
        profile.mkdir(parents=True, exist_ok=True)

    try:
        server = ThreadingHTTPServer(('127.0.0.1', args.port), Handler)
    except OSError as error:
        sys.exit(f'Cannot start on port {args.port}. Close any other piano session. {error}')
    with server:
        if midi:
            threading.Thread(target=midi.poll, daemon=True).start()
        url = f'http://127.0.0.1:{server.server_port}/'
        print(url, flush=True)
        try:
            if args.serve:
                server.serve_forever()
            else:
                threading.Thread(target=server.serve_forever, daemon=True).start()
                try:
                    subprocess.run([browser, '--app=' + url + '?startup=2',
                                    '--user-data-dir=' + str(profile), '--no-first-run',
                                    '--disable-background-networking', '--disable-sync',
                                    '--disable-component-update', '--disable-features=Translate',
                                    '--window-size=1360,850'], check=True)
                finally:
                    server.shutdown()
        except KeyboardInterrupt:
            pass
        finally:
            if midi:
                midi.stop = True


if __name__ == '__main__':
    main()
