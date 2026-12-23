"""Hace cumplir la regla de dependencias hacia adentro de la arquitectura hexagonal."""

import ast
import sys
from pathlib import Path

import pytest

SRC = Path(__file__).resolve().parents[1] / "src"

# Capa -> capas propias que puede importar. Fuera de ellas, solo biblioteca estándar.
ALLOWED = {
    "domain": {"domain"},
    "application": {"application", "domain"},
}


def imported_roots(path: Path) -> set[str]:
    roots: set[str] = set()
    for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
        if isinstance(node, ast.Import):
            roots.update(alias.name.split(".")[0] for alias in node.names)
        elif isinstance(node, ast.ImportFrom) and node.level == 0 and node.module:
            roots.add(node.module.split(".")[0])
    return roots


@pytest.mark.parametrize("layer", sorted(ALLOWED))
def test_layer_only_imports_inner_layers_and_stdlib(layer: str) -> None:
    violations = {
        f"{path.relative_to(SRC)} -> {root}"
        for path in (SRC / layer).rglob("*.py")
        for root in imported_roots(path)
        if root not in ALLOWED[layer] and root not in sys.stdlib_module_names
    }

    assert not violations, f"Dependencias no permitidas: {sorted(violations)}"
