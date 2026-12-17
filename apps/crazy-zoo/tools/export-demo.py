"""Extract small, unmodified showcase paths from the verified Crazy Zoo library."""
import argparse
import json
from pathlib import Path
import zstandard as zstd

app = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("library", type=Path)
library = parser.parse_args().library
root = library / "publish_files"
config = json.loads((library / "configs/config.json").read_text())
modes = json.loads((root / "index.json").read_text())["modes"]
if {item["name"]: item["cost"] for item in modes} != config["costs"]:
    raise ValueError("Cost mismatch")


def select(path, queries):
    results = {}
    with zstd.open(path, "rt") as stream:
        for line in stream:
            book = json.loads(line)
            events = book["events"]
            actions = {e["animal"] for e in events if e["type"] == "animal"}
            for label, (pool, wanted, size) in queries.items():
                if pool != book["criteria"] or not wanted.issubset(actions):
                    continue
                if (label == "Max win") != (book["payoutMultiplier"] == config["maxWin"]*100):
                    continue
                if label == "No win" and len(set(events[1]["board"])) != 8:
                    continue
                score = abs(len(events)-size)
                if label not in results or score < results[label][0]:
                    results[label] = score, book
    return [{"label": label, **results[label][1]} for label in queries]


# Deterministic scenarios, not a local probability model.
queries = {
    "base": {"Gorilla": ("gorilla", {"kangaroo"}, 22), "Tumbles": ("regular", set(), 14),
             "No win": ("loss", set(), 5), "Parrot": ("gorilla", {"parrot"}, 30)},
    "boost": {"Gate upgrade": ("gorilla", {"snake"}, 20), "Gemfall entry": ("gemfall", set(), 55)},
    "scatter": {"Expansion": ("scatter", {"giraffe"}, 24), "Upgrade": ("scatter", {"chameleon"}, 20)},
    "gemfall": {"Local multiplier": ("gemfall", {"hedgehog"}, 60)},
    "stoneheart": {"Collectors": ("stoneheart", {"monkey", "elephant"}, 80)},
    "mystery": {"Epic": ("epic", {"lion"}, 80), "Gemfall": ("gemfall", set(), 60),
                "Stoneheart": ("stoneheart", set(), 75), "Max win": ("epic", set(), 100)},
}
demo = {m["name"]: select(root / m["events"], queries[m["name"]]) for m in modes}
for name, data in [("config", config), ("demo", demo)]:
    (app / f"src/game/{name}.json").write_text(json.dumps(data, separators=(",", ":"))+"\n")
