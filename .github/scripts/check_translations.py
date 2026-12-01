"""Check that every language file has the same texts as the English one.

For each integration below custom_components/ the keys of strings.json and of
every file in translations/ are compared with translations/en.json, and so are
the {placeholders} inside each text. Exits with 1 and one line per problem.

Run from the repository root:  python .github/scripts/check_translations.py
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

PLACEHOLDER = re.compile(r"\{([a-zA-Z0-9_]+)\}")


def flatten(node: object, prefix: str = "") -> dict[str, str]:
    """Return {"config.step.user.title": "text", ...} for a nested JSON object."""
    if not isinstance(node, dict):
        return {prefix: str(node)}
    texts: dict[str, str] = {}
    for key, value in node.items():
        texts.update(flatten(value, f"{prefix}.{key}" if prefix else key))
    return texts


def load(path: Path) -> dict[str, str]:
    return flatten(json.loads(path.read_text(encoding="utf-8")))


def compare(reference: dict[str, str], other: dict[str, str], name: str) -> list[str]:
    problems = [f"{name}: missing {key}" for key in sorted(reference.keys() - other.keys())]
    problems += [f"{name}: not in en.json: {key}" for key in sorted(other.keys() - reference.keys())]
    for key in sorted(reference.keys() & other.keys()):
        expected = set(PLACEHOLDER.findall(reference[key]))
        found = set(PLACEHOLDER.findall(other[key]))
        if expected != found:
            problems.append(f"{name}: {key} has placeholders {sorted(found)}, en.json has {sorted(expected)}")
    return problems


def main() -> int:
    problems: list[str] = []
    checked = 0
    for english in sorted(Path("custom_components").glob("*/translations/en.json")):
        reference = load(english)
        files = [path for path in sorted(english.parent.glob("*.json")) if path != english]
        strings = english.parent.parent / "strings.json"
        if strings.exists():
            files.append(strings)
        for path in files:
            checked += 1
            problems += compare(reference, load(path), path.as_posix())
    for line in problems:
        print(line)
    if not checked:
        print("no translations/en.json found below custom_components/")
        return 1
    print(f"{checked} files compared with en.json, {len(problems)} problems")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
