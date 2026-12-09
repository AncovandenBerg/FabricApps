"""Ghost Rows synthetic ledger generator.

Pure Python on purpose. Nothing here imports Spark, Delta or anything Fabric
specific, so the whole generator and its pattern tests run on a laptop. The
Fabric notebook is a thin wrapper that calls `generate_case` and writes the
frames it returns.
"""

from .names import NameFactory
from .ledger import (
    METHOD_CODES,
    CaseData,
    CaseSolution,
    generate_case,
)

__all__ = [
    'METHOD_CODES',
    'NameFactory',
    'CaseData',
    'CaseSolution',
    'generate_case',
]
