"""Check the actual Xcode-generated action exposed to Shortcuts, not an in-app form."""
import json
import sys
import zipfile
from pathlib import Path

source = Path(sys.argv[1])
if source.suffix == '.ipa':
    with zipfile.ZipFile(source) as archive:
        payload = archive.read('Payload/Finanzas.app/Metadata.appintents/extract.actionsdata')
else:
    payload = source.read_bytes()
metadata = json.loads(payload)
action = metadata['actions']['AddFinanceMovementIntent']
assert action['title']['key'] == 'Registrar movimiento'
parameters = {p['name']: p for p in action['parameters']}
failures = []
if action.get('openAppWhenRun') is not False:
    failures.append('Registrar movimiento must not request foreground launch')
if metadata['actions']['OpenNewExpenseIntent'].get('openAppWhenRun') is not True:
    failures.append('Abrir nuevo gasto must still open the app')
amount = parameters['amount']['valueType'].get('primitive', {}).get('wrapper', {}).get('typeIdentifier')
if amount != 7:  # Xcode's generated primitive identifier for a native Swift Double.
    failures.append(f'amount must be numeric, actual primitive type={amount}')
category = parameters['category']['valueType'].get('entity', {}).get('wrapper', {}).get('typeName')
if category != 'FinanceCategoryEntity':
    failures.append(f'category must be a FinanceCategoryEntity chooser, actual={category}')
if parameters['category']['dynamicOptionsSupport'] != 1:
    failures.append('category must provide dynamic existing categories')
summary = action['actionConfiguration']['actionSummary']['wrapper']
order = summary['summaryString']['parameterIdentifiers'] + summary.get('otherParameterIdentifiers', [])
fields = [name for name in order if name in ('amount', 'category', 'concept', 'date')]
if fields != ['amount', 'category', 'concept', 'date']:
    failures.append(f'field order must be amount/category/concept/date, actual={fields}')
date_type = parameters['date']['valueType'].get('primitive', {}).get('wrapper', {}).get('typeIdentifier')
if date_type != 8:
    failures.append(f'date must be native Date, actual={date_type}')
date_options = parameters['date']['typeSpecificMetadata']
number_options = parameters['amount']['typeSpecificMetadata']
if date_options != ['LNValueTypeMetadataKeyDateFormat', {'int': {'wrapper': 0}}]:
    failures.append('date must explicitly declare date-only input options')
if number_options != ['LNValueTypeMetadataKeyNumberControlStyle', {'int': {'wrapper': 1}}]:
    failures.append('amount must use a numeric field, not a stepper or slider')
if parameters['concept']['valueType'].get('primitive', {}).get('wrapper', {}).get('typeIdentifier') != 0:
    failures.append('concept must remain free text')
for error in failures:
    print('FAIL:', error)
if failures:
    sys.exit(1)
print('PASS: Registrar movimiento exposes numeric amount, dynamic category entity, concept, date-only input in requested order')
print('Amount type:', amount, 'Date options:', parameters['date']['typeSpecificMetadata'])
print('Numeric field options:', parameters['amount']['typeSpecificMetadata'])
