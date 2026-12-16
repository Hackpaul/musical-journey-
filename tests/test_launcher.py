import json
import os
import pathlib
import sys
import tempfile
import threading
import unittest
import urllib.request
from unittest.mock import patch

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
import launcher


class LauncherTests(unittest.TestCase):
    @patch('launcher.sys.platform', 'win32')
    def test_browser_and_profile(self):
        with tempfile.TemporaryDirectory(prefix='Piano Test ') as folder:
            root = pathlib.Path(folder)
            with patch.dict(os.environ, {'LOCALAPPDATA': folder}, clear=True):
                chrome = root / 'Google/Chrome/Application/chrome.exe'
                edge = root / 'Microsoft/Edge/Application/msedge.exe'
                for browser in (chrome, edge):
                    browser.parent.mkdir(parents=True)
                    browser.touch()
                    self.assertEqual(launcher.find_browser(), str(browser))
                    self.assertEqual(launcher.profile_dir(browser),
                                     root / 'Piano Sight Reading' / browser.stem)

    def test_http(self):
        linux = sys.platform.startswith('linux')
        self.assertEqual(launcher.midi is not None, linux)
        with launcher.ThreadingHTTPServer(('127.0.0.1', 0), launcher.Handler) as server:
            thread = threading.Thread(target=server.serve_forever)
            thread.start()
            try:
                def get(path):
                    with urllib.request.urlopen(f'http://127.0.0.1:{server.server_port}/{path}', timeout=5) as response:
                        return response.headers, response.read()
                headers, page = get('')
                self.assertIn(b'startup.mjs', page)
                self.assertIn("default-src 'self'", headers['Content-Security-Policy'])
                self.assertEqual(get('engine.mjs')[0].get_content_type(), 'text/javascript')
                headers, data = get('course.json')
                self.assertEqual(headers.get('X-Raw-Midi'), 'alsa' if linux else None)
                lessons = json.loads(data)
                self.assertEqual(len(lessons), 400)
                self.assertIn(b'<svg', get(lessons[0]['image'])[1])
                self.assertEqual(get('audio/60-55.wav')[1][:4], b'RIFF')
                self.assertEqual(json.loads(get('api/midi')[1]), dict(devices=[], events=[]))
            finally:
                server.shutdown()
                thread.join()
