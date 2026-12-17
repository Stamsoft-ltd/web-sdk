"""Loopback-only QA server. Sample original LUT tickets; no external wallet."""
import argparse
from bisect import bisect_right
import csv
from http.server import BaseHTTPRequestHandler, HTTPServer
from itertools import accumulate, islice
import json
from pathlib import Path
from random import Random
from urllib.parse import urlsplit

import zstandard as zstd

MICRO = 1_000_000
LEVELS = [100_000, 200_000, 500_000, MICRO, 2 * MICRO, 5 * MICRO, 10 * MICRO]


class Library:
    def __init__(self, path, seed):
        self.rng = Random(seed)
        self.modes = {}
        root = path / "publish_files"
        config = json.loads((path / "configs/config.json").read_text())
        local = Path(__file__).resolve().parents[1] / "src/game/config.json"
        if config != json.loads(local.read_text()):
            raise ValueError("Re-export demo: math config differs")
        self.costs = config["costs"]
        for item in json.loads((root / "index.json").read_text())["modes"]:
            name = item["name"]
            with (root / item["weights"]).open() as lut:
                ids, weights, payouts = zip(*(map(int, row) for row in csv.reader(lut)))
            if item["cost"] != self.costs[name] or min(weights) <= 0 or ids != tuple(range(1, len(ids)+1)):
                raise ValueError(f"Bad lookup for {name}")
            self.modes[name] = root / item["events"], list(accumulate(weights)), payouts

    def book(self, mode, book_id=None):
        path, ends, payouts = self.modes[mode]
        if book_id is None:
            book_id = 1 + bisect_right(ends, self.rng.randrange(ends[-1]))
        if not 1 <= book_id <= len(ends):
            raise ValueError("Unknown book")
        # Pilot-sized streams: read only through the requested row, not 54k objects.
        with zstd.open(path, "rt") as stream:
            book = json.loads(next(islice(stream, book_id-1, book_id)))
        if book["id"] != book_id or book["payoutMultiplier"] != payouts[book_id-1]:
            raise ValueError("Book/lookup mismatch")
        return {"betID": book_id, "mode": mode, "state": book["events"],
                "payoutMultiplier": book["payoutMultiplier"] / 100, "active": False}


class Mock(BaseHTTPRequestHandler):
    def send(self, data, status=200):
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.end_headers()
        self.wfile.write(json.dumps(data).encode())

    def do_OPTIONS(self):
        self.send({})

    def do_GET(self):
        try:
            _, bet, replay, game, version, mode, ident = urlsplit(self.path).path.split("/")
            if (bet, replay, game, version) != ("bet", "replay", "crazy_zoo", "1"):
                raise ValueError
            self.send(library.book(mode, int(ident)))
        except (ValueError, KeyError, StopIteration):
            self.send({"error": "Unknown replay"}, 404)

    def do_POST(self):
        try:
            size = int(self.headers["Content-Length"])
            if not 0 < size < 4096:
                raise ValueError
            data = json.loads(self.rfile.read(size))
            sid = data["sessionID"]
            if not isinstance(sid, str) or not sid:
                raise ValueError
            wallet = wallets.setdefault(sid, {"balance": {"amount": 10000 * MICRO, "currency": "USD"}, "round": None})
            balance, current = wallet["balance"], wallet["round"]
            if self.path == "/wallet/authenticate":
                self.send({**wallet, "config": {
                    "betLevels": LEVELS, "defaultBetLevel": MICRO, "jurisdiction": {},
                    "betModes": {m: {"costMultiplier": cost} for m, cost in library.costs.items()},
                }})
            elif self.path == "/wallet/play" and not current:
                amount, mode = data["amount"], data["mode"]
                cost = library.costs[mode] * amount
                if amount not in LEVELS or cost > balance["amount"] or data["currency"] != "USD":
                    raise ValueError
                book = library.book(mode)
                payout = round(amount * book["payoutMultiplier"])
                balance["amount"] -= cost
                book.update(active=payout > 0, amount=amount, payout=payout, event="0")
                if book["active"]:
                    wallet["round"] = book
                print(f"{mode} book {book['betID']}", flush=True)
                self.send({"round": book, "balance": balance})
            elif self.path == "/bet/event" and current:
                index = int(data["event"])
                if not 0 <= index < len(current["state"]):
                    raise ValueError
                current["event"] = str(index)
                self.send({"event": current["event"]})
            elif self.path == "/wallet/end-round" and current:
                balance["amount"] += current["payout"]
                wallet["round"] = None
                self.send({"balance": balance})
            else:
                raise ValueError
        except (TypeError, ValueError, KeyError, StopIteration):
            self.send({"error": "Invalid QA request"}, 400)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("library", type=Path)
    parser.add_argument("--seed", type=int, default=20261217)
    parser.add_argument("--port", type=int, default=8791)
    args = parser.parse_args()
    library = Library(args.library, args.seed)
    wallets = {}
    server = HTTPServer(("127.0.0.1", args.port), Mock)
    print(f"Crazy Zoo QA only: http://127.0.0.1:{args.port}", flush=True)
    server.serve_forever()
