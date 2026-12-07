#!/usr/bin/env python3
import argparse
import base64
import binascii
import functools
import hmac
import http.server
import os
import secrets
import sys

HOST = "127.0.0.1"
INDEX = "/index.html"
MIN_PASSPHRASE_LENGTH = 16


class SpecHandler(http.server.SimpleHTTPRequestHandler):
    passphrase = None

    def authorized(self):
        if self.passphrase is None:
            return True
        scheme, _, value = self.headers.get("Authorization", "").partition(" ")
        if scheme.lower() != "basic":
            return False
        try:
            decoded = base64.b64decode(value.strip(), validate=True)
        except (binascii.Error, ValueError):
            return False
        _, separator, given = decoded.partition(b":")
        return bool(separator) and hmac.compare_digest(given, self.passphrase)

    def challenge(self):
        self.send_response(401)
        self.send_header("WWW-Authenticate", 'Basic realm="spec", charset="UTF-8"')
        self.send_header("Content-Length", "0")
        self.end_headers()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def redirect_to_index(self):
        self.send_response(302)
        self.send_header("Location", INDEX)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def refused(self, path):
        root = os.path.realpath(self.directory)
        real = os.path.realpath(path)
        if os.path.commonpath([real, root]) != root:
            return True
        for relative in (os.path.relpath(path, self.directory), os.path.relpath(real, root)):
            if any(segment.startswith(".") for segment in relative.split(os.sep) if segment):
                return True
        return False

    def send_head(self):
        path = self.translate_path(self.path)
        if self.refused(path) or os.path.isdir(path):
            self.send_error(404)
            return None
        return super().send_head()

    def gate(self, serve):
        if self.path == "/":
            self.redirect_to_index()
        elif self.authorized():
            serve()
        else:
            self.challenge()

    def do_GET(self):
        self.gate(super().do_GET)

    def do_HEAD(self):
        self.gate(super().do_HEAD)


def main():
    parser = argparse.ArgumentParser(description="Serve a spec repository on one address, open by default or behind HTTP Basic Auth with --share.")
    parser.add_argument("--port", type=int, required=True)
    parser.add_argument("--directory", required=True)
    parser.add_argument("--host", default=HOST)
    parser.add_argument("--share", action="store_true")
    args = parser.parse_args()

    directory = os.path.abspath(args.directory)
    if not os.path.isdir(directory):
        print(f"serve.py: directory not found: {directory}", file=sys.stderr)
        return 2

    passphrase = os.environ.get("SPEC_PASSPHRASE", "")
    generated = args.share and not passphrase
    if not args.share:
        if passphrase:
            print("serve.py: SPEC_PASSPHRASE is set but --share is not; pass --share to require it, or unset it", file=sys.stderr)
            return 2
    elif generated:
        passphrase = secrets.token_urlsafe(18)
    elif len(passphrase) < MIN_PASSPHRASE_LENGTH:
        print(f"serve.py: SPEC_PASSPHRASE must have at least {MIN_PASSPHRASE_LENGTH} characters", file=sys.stderr)
        return 2
    SpecHandler.passphrase = passphrase.encode("utf-8") if args.share else None

    handler = functools.partial(SpecHandler, directory=directory)
    try:
        server = http.server.ThreadingHTTPServer((args.host, args.port), handler)
    except OSError as error:
        print(f"serve.py: cannot bind {args.host}:{args.port}: {error.strerror}", file=sys.stderr)
        return 1

    if generated:
        print(f"passphrase: {passphrase}", flush=True)
    access = "(any username)" if args.share else "without a passphrase"
    print(f"serving {directory} on http://{args.host}:{args.port}/ {access}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
