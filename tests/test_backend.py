import json
from contextlib import closing
import shutil
import sqlite3
import sys
import tempfile
import threading
import unittest
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import server

class BackendTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.original = server.ROOT
        server.ROOT = self.root
        for name in ("trained.json", "schema.sql", "index.html"):
            shutil.copy2(ROOT / name, self.root / name)
        server.check()
        self.server = server.ThreadingHTTPServer(("127.0.0.1", 0), server.API)
        self.base = "http://127.0.0.1:" + str(self.server.server_port)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=3)
        server.ROOT = self.original
        self.tmp.cleanup()

    def request(self, path, data=None):
        req = urllib.request.Request(self.base + path,
            data=None if data is None else json.dumps(data).encode(),
            headers={"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=5) as res:
                return res.status, res.read()
        except urllib.error.HTTPError as res:
            return res.code, res.read()

    def test_health(self):
        status, body = self.request("/api/health")
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body)["status"], "ok")
        self.assertEqual(self.request("/")[0], 200)
        self.assertEqual(self.request("/missing")[0], 404)

    def test_accepted_event_persists_and_invalid_rejected(self):
        payload = dict(model="Recorded CNN", gesture="Point", confidence=.92, latency=3, planet=2)
        self.assertEqual(self.request("/api/events", payload)[0], 201)
        self.assertEqual(self.request("/api/events", {**payload, "confidence": 2})[0], 400)
        self.assertEqual(self.request("/api/events", {**payload, "gesture": "INVALID"})[0], 400)
        status, body = self.request("/api/events")
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body)["count"], 1)
        with closing(sqlite3.connect(self.root / "orbit.sqlite3")) as db:
            self.assertEqual(db.execute("SELECT planet FROM events").fetchone()[0], 2)
            self.assertEqual(db.execute("SELECT count(*) FROM model_runs").fetchone()[0], 2)
            self.assertEqual(db.execute("PRAGMA integrity_check").fetchone()[0], "ok")

if __name__ == "__main__":
    unittest.main()
