"""Assemble the Fabric notebook from the tested generator package.

The notebook is generated, never hand edited. Fabric notebooks cannot import a
local package, and keeping a second copy of the generator inside an .ipynb
would drift from the one the tests actually run. So the package is the single
source of truth and this script inlines it.

Relative imports are stripped because everything lands in one namespace.

Run from the `notebooks` directory:  py -3 build_notebook.py
"""

from __future__ import annotations

import json
import re
from pathlib import Path

HERE = Path(__file__).parent
PACKAGE = HERE / 'ghost_rows'
OUTPUT = HERE / 'generate_ledger.ipynb'

# Deployment target. These are item identifiers, not secrets, and they have to
# travel with the notebook: Fabric reads the default lakehouse from the
# notebook's own metadata, so a notebook without them writes nowhere.
WORKSPACE_ID = 'f4fb8f64-1315-4a9d-ab37-9b4f1f2dc533'
LAKEHOUSE_ID = '5deae0ff-8f1e-47d0-9a51-34407ba17731'
LAKEHOUSE_NAME = 'ghost_rows_ledger'

# Order matters: names is used by ledger, ledger defines the constants the
# rest use.
MODULES = ('names.py', 'ledger.py', 'builder.py', 'queries.py')

RELATIVE_IMPORT = re.compile(r'^from \.\w* import .*$|^from \. import .*$')
MULTILINE_RELATIVE = re.compile(
    r'^from \.\w+ import \($.*?^\)$', re.MULTILINE | re.DOTALL
)


FUTURE_IMPORT = 'from __future__ import annotations'


def strip_relative_imports(source: str) -> str:
    """Remove intra-package imports. One namespace needs none of them.

    `from __future__` goes too. Notebook cells compile separately so it would
    survive there, but stripping it keeps the inlined source valid when
    concatenated, which is how the build is verified. The annotations in this
    package are all natively valid on Python 3.10 and up, which every current
    Fabric runtime is.
    """
    source = MULTILINE_RELATIVE.sub('', source)
    kept = [
        line
        for line in source.splitlines()
        if not RELATIVE_IMPORT.match(line.strip())
        and line.strip() != FUTURE_IMPORT
    ]
    return '\n'.join(kept)


def code_cell(source: str) -> dict:
    return {
        'cell_type': 'code',
        'execution_count': None,
        'metadata': {},
        'outputs': [],
        'source': source.rstrip().splitlines(keepends=True),
    }


def markdown_cell(source: str) -> dict:
    return {
        'cell_type': 'markdown',
        'metadata': {},
        'source': source.rstrip().splitlines(keepends=True),
    }


INTRO = """# Ghost Rows: synthetic ledger generator

Builds one reproducible municipal procurement ledger and writes it to the
attached Lakehouse as Delta tables.

**Synthetic data only.** Every name, company, town, IBAN and company number
here is generated. The IBANs carry an invalid checksum and a bank code that
does not exist, and the company numbers are deliberately not the 8 bare digits
a real registration would be. No real person or organisation appears in this
data.

This notebook is **generated** from `notebooks/ghost_rows/` by
`notebooks/build_notebook.py`. Do not edit it by hand: edit the package, run
its tests, and rebuild. The package is what the 68 pattern tests run against.
"""

DEPENDENCIES = """# No install step on purpose.
#
# This notebook needs only numpy and pandas, both already present in every
# Fabric Spark runtime. The generator used to depend on Faker, which meant a
# %pip install cell; that was removed because an install inside a notebook job
# is an avoidable moving part, and because Faker's output changes between
# releases, which would have broken "the same seed gives the same data".
#
# Names now come from lists held in the repository. See ghost_rows/names.py.
import numpy as np
import pandas as pd

print('numpy', np.__version__, '| pandas', pd.__version__)"""

PARAMS = """# Fabric parameter cell. Override the seed when running this as a job.
SEED = 42
CASE_ID = None
WRITE_MODE = 'overwrite'"""

RUNNER = '''import datetime as dt

import pandas as pd

case = generate_case(SEED, CASE_ID)

print(f'case_id   : {case.case_id}')
print(f'seed      : {case.seed}')
print('tables    :')
for table_name, frame in case.tables().items():
    print(f'  {table_name:16s} {len(frame):>8,} rows')


def to_spark_ready(frame: pd.DataFrame) -> pd.DataFrame:
    """Spark will not infer datetime.date inside an object column."""
    out = frame.copy()
    for column in out.columns:
        sample = out[column].dropna()
        if len(sample) and isinstance(sample.iloc[0], dt.date):
            out[column] = pd.to_datetime(out[column])
    return out


for table_name, frame in case.tables().items():
    spark_frame = spark.createDataFrame(to_spark_ready(frame))
    # overwriteSchema: a column renamed between runs (kvk_number to company_number)
    # is a schema change, and Delta refuses to overwrite one without it.
    (spark_frame.write.mode(WRITE_MODE).option('overwriteSchema', 'true')
        .format('delta').saveAsTable(table_name))
    print(f'wrote {table_name}')
'''

SOLUTION = '''# The answer. It is written to its own table so it can be loaded into the app
# database separately, and it must never reach the browser. See rule 1.
solution = pd.DataFrame([{
    'case_id': case.solution.case_id,
    'culprit_id': case.solution.culprit_id,
    'method_code': case.solution.method_code,
    'seed': case.seed,
    'generated_at': pd.Timestamp.utcnow().tz_localize(None),
}])

(spark.createDataFrame(solution).write.mode(WRITE_MODE)
    .option('overwriteSchema', 'true').format('delta')
    .saveAsTable('CaseSolution'))

print('wrote CaseSolution for', case.case_id)
print('culprit and method withheld from this output on purpose.')
'''

VERIFY = '''# Prove the planted patterns survived the round trip into Delta.
for method, vendor_ids in case.pattern_carriers.items():
    print(f'{method:14s} carried by {vendor_ids}')

print()
print('Every pattern is carried by two vendors, which is why no single')
print('query can name the culprit. See notebooks/tests/test_ledger.py.')
'''


def build() -> None:
    parameter_cell = code_cell(PARAMS)
    # Fabric reads this tag to decide which cell a job run may override.
    parameter_cell['metadata'] = {'tags': ['parameters']}

    cells = [
        markdown_cell(INTRO),
        code_cell(DEPENDENCIES),
        parameter_cell,
    ]

    for module in MODULES:
        source = (PACKAGE / module).read_text(encoding='utf-8')
        cells.append(
            markdown_cell(f'## Generator source: `{module}`')
        )
        cells.append(code_cell(strip_relative_imports(source)))

    cells.append(markdown_cell('## Generate and write the Lakehouse tables'))
    cells.append(code_cell(RUNNER))
    cells.append(markdown_cell('## Write the solution'))
    cells.append(code_cell(SOLUTION))
    cells.append(markdown_cell('## Verify the planted patterns'))
    cells.append(code_cell(VERIFY))

    notebook = {
        'cells': cells,
        'metadata': {
            'kernelspec': {
                'display_name': 'Synapse PySpark',
                'name': 'synapse_pyspark',
            },
            'language_info': {'name': 'python'},
            'microsoft': {'language': 'python'},
            'dependencies': {
                'lakehouse': {
                    'default_lakehouse': LAKEHOUSE_ID,
                    'default_lakehouse_name': LAKEHOUSE_NAME,
                    'default_lakehouse_workspace_id': WORKSPACE_ID,
                }
            },
        },
        'nbformat': 4,
        'nbformat_minor': 5,
    }

    OUTPUT.write_text(
        json.dumps(notebook, indent=1, ensure_ascii=False), encoding='utf-8'
    )
    print(f'wrote {OUTPUT.name} with {len(cells)} cells')


if __name__ == '__main__':
    build()
