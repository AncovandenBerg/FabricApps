"""Generate and deploy the Ghost Rows Direct Lake semantic model.

Fabric IQ answers questions against a Power BI artifact, so the game needs a
semantic model over the Lakehouse. This emits its TMDL and posts it through the
Fabric Items API.

Written as a generator rather than hand maintained TMDL for the same reason as
`notebooks/build_notebook.py`: the schema is declared once, here, and the eleven
TMDL files follow from it.

Design notes that matter:

* **Direct Lake, not Import.** The source is OneLake, so partitions are
  `entity` with `mode: directLake` against a shared `AzureStorage.DataLake`
  named expression. No Power Query, no refresh of copied data.
* **`casesolution` is deliberately absent.** It holds the answer. Rule 1 says it
  never reaches a client, and a semantic model is a client surface, so it is not
  in the model at all rather than hidden inside it.
* **The active relationships form a tree.** Seven tables, six active
  relationships, fully connected, so there is exactly one path between any two
  tables and Power BI has no ambiguity to resolve. The relationships that would
  close a loop are present but inactive, which keeps them available to
  `USERELATIONSHIP` without breaking the model.
* **Friendly names everywhere.** Fabric IQ reads a natural language question, so
  columns are `Vendor Name`, not `name`, and every table and column carries a
  description. `sourceColumn` keeps the mapping to the Lakehouse.

Run from the repository root:  py -3 semantic-model/build_model.py --deploy
"""

from __future__ import annotations

import argparse
import base64
import json
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

WORKSPACE_ID = 'f4fb8f64-1315-4a9d-ab37-9b4f1f2dc533'
LAKEHOUSE_ID = '5deae0ff-8f1e-47d0-9a51-34407ba17731'
MODEL_NAME = 'ghost_rows_ledger_model'
EXPRESSION_NAME = 'DirectLake - Ghost Rows'

HERE = Path(__file__).parent
DEFINITION = HERE / 'definition'

FABRIC_API = 'https://api.fabric.microsoft.com/v1'
FABRIC_RESOURCE = 'https://api.fabric.microsoft.com'

TAB = '\t'


# (friendly name, source column, dataType, hidden, description)
Column = tuple[str, str, str, bool, str]


def col(name: str, source: str, dtype: str, hidden: bool, desc: str) -> Column:
    return (name, source, dtype, hidden, desc)


TABLES: dict[str, dict] = {
    'Department': {
        'entity': 'department',
        'description': 'Municipal departments that hold the budgets.',
        'columns': [
            col('Department Id', 'department_id', 'string', True,
                'Key. Hidden because it is plumbing, not a fact.'),
            col('Department Name', 'name', 'string', False,
                'Name of the department, for example Planning.'),
            col('Budget EUR', 'budget_eur', 'double', False,
                'Annual budget for the department in euro.'),
        ],
        'measures': [
            ('# Departments', 'COUNTROWS(Department)', '#,##0',
             'Number of departments in the ledger.'),
        ],
    },
    'Employee': {
        'entity': 'employee',
        'description': (
            'People who raise, approve and are paid against the ledger. '
            'Their approval limit is what makes split invoices detectable.'
        ),
        'columns': [
            col('Employee Id', 'employee_id', 'string', True, 'Key.'),
            col('Employee Name', 'name', 'string', False, 'Full name.'),
            col('Department Id', 'department_id', 'string', True,
                'Foreign key to the department.'),
            col('Role', 'role', 'string', False,
                'Job role, which determines the approval limit.'),
            col('Approval Limit EUR', 'approval_limit_eur', 'double', False,
                'Largest invoice in euro this person may approve alone. '
                'Invoices that sit just under it are worth a second look.'),
            col('IBAN', 'iban', 'string', False,
                'Bank account. Synthetic and deliberately invalid. '
                'A vendor sharing this account is a serious finding.'),
        ],
        'measures': [
            ('# Employees', 'COUNTROWS(Employee)', '#,##0',
             'Number of employees.'),
            ('Average Approval Limit EUR',
             'AVERAGE(Employee[Approval Limit EUR])', '#,##0',
             'Mean approval limit across the selected employees.'),
        ],
    },
    'Vendor': {
        'entity': 'vendor',
        'description': (
            'Suppliers that invoice the municipality. Every identifier here '
            'is synthetic.'
        ),
        'columns': [
            col('Vendor Id', 'vendor_id', 'string', True, 'Key.'),
            col('Vendor Name', 'name', 'string', False, 'Company name.'),
            col('City', 'city', 'string', False, 'City the supplier trades from.'),
            col('Company Number', 'company_number', 'string', False,
                'Company registration. Synthetic and deliberately not the '
                'shape of a real one.'),
            col('IBAN', 'iban', 'string', False,
                'Bank account the supplier is paid into.'),
            col('Created Date', 'created_date', 'dateTime', False,
                'When the supplier record was created. A recent date on a '
                'supplier with no purchase orders is worth attention.'),
        ],
        'measures': [
            ('# Vendors', 'COUNTROWS(Vendor)', '#,##0',
             'Number of suppliers.'),
        ],
    },
    'PurchaseOrder': {
        'entity': 'purchaseorder',
        'table_name': "'Purchase Order'",
        'description': (
            'Orders raised before the spend. An invoice with no purchase '
            'order is not automatically wrong, but it is unusual.'
        ),
        'columns': [
            col('PO Id', 'po_id', 'string', True, 'Key.'),
            col('Department Id', 'department_id', 'string', True,
                'Foreign key to the department.'),
            col('Vendor Id', 'vendor_id', 'string', True,
                'Foreign key to the supplier.'),
            col('Requester Id', 'requester_id', 'string', True,
                'Foreign key to the employee who raised the order.'),
            col('PO Date', 'po_date', 'dateTime', False,
                'Date the purchase order was raised.'),
            col('Amount EUR', 'amount_eur', 'double', False,
                'Ordered amount in euro.'),
        ],
        'measures': [
            ('# Purchase Orders', "COUNTROWS('Purchase Order')", '#,##0',
             'Number of purchase orders.'),
            ('Total Ordered EUR', "SUM('Purchase Order'[Amount EUR])",
             '#,##0.00', 'Total value ordered in euro.'),
        ],
    },
    'Invoice': {
        'entity': 'invoice',
        'description': (
            'The central fact table. One row per invoice received. Leading '
            'digits across a healthy supplier follow Benford, so a supplier '
            'whose digits do not are worth investigating.'
        ),
        'columns': [
            col('Invoice Id', 'invoice_id', 'string', True, 'Key.'),
            col('PO Id', 'po_id', 'string', True,
                'Foreign key to the purchase order. Empty when the invoice '
                'arrived without one.'),
            col('Vendor Id', 'vendor_id', 'string', True,
                'Foreign key to the supplier.'),
            col('Invoice Date', 'invoice_date', 'dateTime', False,
                'Date on the invoice. December runs high because of year end '
                'budget spend.'),
            col('Amount EUR', 'amount_eur', 'double', False,
                'Invoiced amount in euro.'),
            col('Description', 'description', 'string', False,
                'What the invoice says it is for.'),
        ],
        'measures': [
            ('# Invoices', 'COUNTROWS(Invoice)', '#,##0',
             'Number of invoices.'),
            ('Total Invoiced EUR', 'SUM(Invoice[Amount EUR])', '#,##0.00',
             'Total invoiced in euro.'),
            ('Average Invoice EUR', 'AVERAGE(Invoice[Amount EUR])',
             '#,##0.00', 'Mean invoice value in euro.'),
            ('Largest Invoice EUR', 'MAX(Invoice[Amount EUR])', '#,##0.00',
             'Largest single invoice in euro.'),
        ],
    },
    'Approval': {
        'entity': 'approval',
        'description': (
            'Who signed off which invoice, and when. The link between an '
            'invoice and the person who benefited from approving it.'
        ),
        'columns': [
            col('Approval Id', 'approval_id', 'string', True, 'Key.'),
            col('Invoice Id', 'invoice_id', 'string', True,
                'Foreign key to the invoice.'),
            col('Approver Id', 'approver_id', 'string', True,
                'Foreign key to the approving employee.'),
            col('Approved At', 'approved_at', 'dateTime', False,
                'When the approval was recorded.'),
        ],
        'measures': [
            ('# Approvals', 'COUNTROWS(Approval)', '#,##0',
             'Number of approvals.'),
        ],
    },
    'Payment': {
        'entity': 'payment',
        'description': (
            'Money actually leaving the municipality, and the account it went '
            'to. Follow this rather than the invoice when asking who was paid.'
        ),
        'columns': [
            col('Payment Id', 'payment_id', 'string', True, 'Key.'),
            col('Invoice Id', 'invoice_id', 'string', True,
                'Foreign key to the invoice.'),
            col('Paid Date', 'paid_date', 'dateTime', False,
                'Date the payment was made.'),
            col('Amount EUR', 'amount_eur', 'double', False,
                'Amount paid in euro.'),
            col('To IBAN', 'to_iban', 'string', False,
                'Account the money was paid into. Compare against employee '
                'bank accounts.'),
        ],
        'measures': [
            ('# Payments', 'COUNTROWS(Payment)', '#,##0',
             'Number of payments.'),
            ('Total Paid EUR', 'SUM(Payment[Amount EUR])', '#,##0.00',
             'Total paid out in euro.'),
        ],
    },
}

# fromColumn is the many side, toColumn the one side.
# The six active relationships form a spanning tree over the seven tables, so
# there is never more than one path between any pair. The inactive ones would
# each close a loop.
RELATIONSHIPS: list[dict] = [
    {'name': 'Employee to Department', 'from': ('Employee', 'Department Id'),
     'to': ('Department', 'Department Id'), 'active': True},
    {'name': 'Invoice to Vendor', 'from': ('Invoice', 'Vendor Id'),
     'to': ('Vendor', 'Vendor Id'), 'active': True},
    {'name': 'Invoice to Purchase Order', 'from': ('Invoice', 'PO Id'),
     'to': ('Purchase Order', 'PO Id'), 'active': True},
    # Bidirectional on purpose, and the model does not work without it.
    # Filters travel from the one side to the many side, so
    # Department -> Employee -> Approval flows, but Approval -> Invoice points
    # the wrong way and the chain dies there. Without this, every "by
    # approver" and "by department" question silently returns the grand total
    # for every row instead of a breakdown. Safe here because the active
    # relationships form a tree, so making one edge bidirectional creates no
    # ambiguous path.
    {'name': 'Approval to Invoice', 'from': ('Approval', 'Invoice Id'),
     'to': ('Invoice', 'Invoice Id'), 'active': True, 'both': True},
    {'name': 'Approval to Employee', 'from': ('Approval', 'Approver Id'),
     'to': ('Employee', 'Employee Id'), 'active': True},
    {'name': 'Payment to Invoice', 'from': ('Payment', 'Invoice Id'),
     'to': ('Invoice', 'Invoice Id'), 'active': True},
    # Inactive: each of these would create a second path and make the model
    # ambiguous. Kept for USERELATIONSHIP.
    {'name': 'Purchase Order to Vendor',
     'from': ('Purchase Order', 'Vendor Id'),
     'to': ('Vendor', 'Vendor Id'), 'active': False},
    {'name': 'Purchase Order to Department',
     'from': ('Purchase Order', 'Department Id'),
     'to': ('Department', 'Department Id'), 'active': False},
    {'name': 'Purchase Order to Requester',
     'from': ('Purchase Order', 'Requester Id'),
     'to': ('Employee', 'Employee Id'), 'active': False},
]


def quote(name: str) -> str:
    """TMDL needs single quotes around names with spaces or punctuation."""
    if any(c in name for c in " .=:'"):
        return "'" + name.replace("'", "''") + "'"
    return name


def table_tmdl(key: str, spec: dict) -> str:
    name = spec.get('table_name', key)
    lines: list[str] = []
    for line in spec['description'].split('. '):
        line = line.strip().rstrip('.')
        if line:
            lines.append(f'/// {line}.')
    lines.append(f'table {name}')
    lines.append('')

    for measure_name, dax, fmt, desc in spec.get('measures', []):
        lines.append(f'{TAB}/// {desc}')
        lines.append(f'{TAB}measure {quote(measure_name)} = {dax}')
        lines.append(f'{TAB}{TAB}formatString: {fmt}')
        lines.append('')

    for col_name, source, dtype, hidden, desc in spec['columns']:
        lines.append(f'{TAB}/// {desc}')
        lines.append(f'{TAB}column {quote(col_name)}')
        lines.append(f'{TAB}{TAB}dataType: {dtype}')
        if hidden:
            lines.append(f'{TAB}{TAB}isHidden')
        if dtype in ('double', 'decimal', 'int64') and not hidden:
            lines.append(f'{TAB}{TAB}summarizeBy: sum')
        else:
            lines.append(f'{TAB}{TAB}summarizeBy: none')
        lines.append(f'{TAB}{TAB}sourceColumn: {source}')
        lines.append('')

    partition = quote(f'{key} partition')
    lines.append(f'{TAB}partition {partition} = entity')
    lines.append(f'{TAB}{TAB}mode: directLake')
    lines.append(f'{TAB}{TAB}source')
    lines.append(f'{TAB}{TAB}{TAB}entityName: {spec["entity"]}')
    # No schemaName. This Lakehouse is not schema enabled, so OneLake has no
    # dbo level and every entity fails to resolve with "source tables either
    # do not exist or access was denied". The dbo you see through the SQL
    # endpoint is that endpoint's own projection, not the OneLake layout.
    lines.append(f'{TAB}{TAB}{TAB}expressionSource: {quote(EXPRESSION_NAME)}')
    lines.append('')
    return '\n'.join(lines)


def relationships_tmdl() -> str:
    lines: list[str] = []
    for rel in RELATIONSHIPS:
        from_table, from_col = rel['from']
        to_table, to_col = rel['to']
        # No `///` description here. A relationship does not accept one, and
        # the engine rejects the whole model with
        # "Property 'description' is unknown and is not expected in the
        # situation it appears." The reasoning lives in RELATIONSHIPS above.
        lines.append(f'relationship {quote(rel["name"])}')
        if not rel['active']:
            lines.append(f'{TAB}isActive: false')
        if rel.get('both'):
            lines.append(f'{TAB}crossFilteringBehavior: bothDirections')
        lines.append(
            f'{TAB}fromColumn: {quote(from_table)}.{quote(from_col)}'
        )
        lines.append(f'{TAB}toColumn: {quote(to_table)}.{quote(to_col)}')
        lines.append('')
    return '\n'.join(lines)


def model_tmdl() -> str:
    lines = [
        'model Model',
        f'{TAB}culture: en-US',
        f'{TAB}defaultPowerBIDataSourceVersion: powerBI_V3',
        f'{TAB}sourceQueryCulture: en-US',
        '',
    ]
    for key, spec in TABLES.items():
        lines.append(f'ref table {spec.get("table_name", key)}')
    lines.append('')
    return '\n'.join(lines)


def expressions_tmdl() -> str:
    url = f'https://onelake.dfs.fabric.microsoft.com/{WORKSPACE_ID}/{LAKEHOUSE_ID}'
    # No `///` description here either. A named expression does not accept
    # one; see the note in relationships_tmdl.
    return '\n'.join([
        f'expression {quote(EXPRESSION_NAME)} =',
        f'{TAB}{TAB}let',
        f'{TAB}{TAB}{TAB}Source = AzureStorage.DataLake('
        f'"{url}", [HierarchicalNavigation=true])',
        f'{TAB}{TAB}in',
        f'{TAB}{TAB}{TAB}Source',
        '',
    ])


def write_definition() -> dict[str, str]:
    """Write every TMDL part to disk and return path -> content."""
    parts: dict[str, str] = {}

    parts['definition.pbism'] = json.dumps(
        {
            '$schema': 'https://developer.microsoft.com/json-schemas/fabric/'
                       'item/semanticModel/definitionProperties/1.0.0/schema.json',
            'version': '4.2',
            'settings': {'qnaEnabled': True},
        },
        indent=2,
    )
    parts['definition/database.tmdl'] = (
        'database\n'
        f'{TAB}compatibilityLevel: 1702\n'
        f'{TAB}compatibilityMode: powerBI\n'
    )
    parts['definition/model.tmdl'] = model_tmdl()
    parts['definition/expressions.tmdl'] = expressions_tmdl()
    parts['definition/relationships.tmdl'] = relationships_tmdl()

    for key, spec in TABLES.items():
        file_name = spec.get('table_name', key).strip("'")
        parts[f'definition/tables/{file_name}.tmdl'] = table_tmdl(key, spec)

    for path, content in parts.items():
        target = HERE / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(content, encoding='utf-8')

    return parts


def token() -> str:
    out = subprocess.run(
        ['az', 'account', 'get-access-token', '--resource', FABRIC_RESOURCE,
         '--query', 'accessToken', '-o', 'tsv'],
        capture_output=True, text=True, shell=True, check=True,
    )
    return out.stdout.strip()


def request(method: str, url: str, bearer: str, body: dict | None = None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header('Authorization', f'Bearer {bearer}')
    req.add_header('Content-Type', 'application/json')
    try:
        with urllib.request.urlopen(req) as response:
            raw = response.read().decode()
            return response.status, dict(response.headers), (
                json.loads(raw) if raw.strip() else {}
            )
    except urllib.error.HTTPError as exc:
        return exc.code, dict(exc.headers), exc.read().decode()


def deploy(parts: dict[str, str]) -> None:
    bearer = token()

    status, _, existing = request(
        'GET', f'{FABRIC_API}/workspaces/{WORKSPACE_ID}/semanticModels', bearer
    )
    if status == 200:
        for item in existing.get('value', []):
            if item.get('displayName') == MODEL_NAME:
                print(f'deleting existing model {item["id"]}')
                request(
                    'DELETE',
                    f'{FABRIC_API}/workspaces/{WORKSPACE_ID}'
                    f'/semanticModels/{item["id"]}',
                    bearer,
                )

    payload = {
        'displayName': MODEL_NAME,
        'description': (
            'Direct Lake model over the Ghost Rows synthetic procurement '
            'ledger. Synthetic data only. The case solution table is '
            'deliberately not part of this model.'
        ),
        'definition': {
            'format': 'TMDL',
            'parts': [
                {
                    'path': path,
                    'payload': base64.b64encode(
                        content.encode('utf-8')
                    ).decode(),
                    'payloadType': 'InlineBase64',
                }
                for path, content in parts.items()
            ],
        },
    }

    status, headers, body = request(
        'POST', f'{FABRIC_API}/workspaces/{WORKSPACE_ID}/semanticModels',
        bearer, payload,
    )
    print(f'create HTTP {status}')
    if status in (200, 201):
        print(json.dumps(body, indent=2)[:600])
    elif status == 202:
        print('accepted, operation:', headers.get('Location'))
    else:
        print('FAILED:', body)
        sys.exit(1)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument('--deploy', action='store_true')
    args = parser.parse_args()

    parts = write_definition()
    print(f'wrote {len(parts)} TMDL parts to {DEFINITION.parent}')
    for path in parts:
        print(f'  {path}')

    if args.deploy:
        deploy(parts)


if __name__ == '__main__':
    main()
