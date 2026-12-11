#!/usr/bin/env python3
"""托管 publish-proof 产出的 public 目录：
- 真实文件（/assets/*、/school.html、/desk.html）直接返回；
- 其余路径回退 index.html，使 history 路由（/publish-board、/school）可直接访问。
用法：python serve_release.py [public_dir] [port]
"""
import os
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

PUBLIC_DIR = sys.argv[1] if len(sys.argv) > 1 else "/workspace/frontend/proof-releases/EDITION-01/public"
PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 8099


class SpaHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=PUBLIC_DIR, **kwargs)

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        rel = path.lstrip("/")
        candidate = os.path.join(PUBLIC_DIR, rel)
        if rel and os.path.isfile(candidate):
            return super().do_GET()
        # SPA / 多页入口回退：/school.html 本身是真实文件，已在上面命中。
        self.path = "/index.html"
        return super().do_GET()

    def log_message(self, fmt, *args):
        sys.stderr.write("[serve] %s\n" % (fmt % args))


if __name__ == "__main__":
    os.chdir(PUBLIC_DIR)
    server = ThreadingHTTPServer(("127.0.0.1", PORT), SpaHandler)
    print(f"serving {PUBLIC_DIR} at http://127.0.0.1:{PORT}", flush=True)
    server.serve_forever()
