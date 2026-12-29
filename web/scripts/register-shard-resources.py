"""Enable only verified resource shards matching the current inventory."""
import json
from pathlib import Path

root = Path(__file__).resolve().parents[2]
work = root / 'work/resource-migration'
inventory = json.loads((work / 'inventory.json').read_text('utf8'))
enabled = {}
pending = []
for group in inventory['groups']:
    receipt = work / (group['repo'] + '-verified.json')
    record = json.loads(receipt.read_text('utf8'))['groups'].get(group['id']) if receipt.exists() else None
    if (not record or not all(record['images'].values()) or record['base'] != group['base']
            or set(record['images']) != {inventory['assets'][key]['url'] for key in group['assets']}
            or record['stories'] != {story['id']: [story['path'], story['version']] for story in group['stories']}):
        pending.append(group['id'])
        continue
    enabled[group['id']] = record
(root / 'web/pages/resource-shards.json').write_text(json.dumps(enabled, ensure_ascii=False, indent=2) + '\n', encoding='utf8')
print('Enabled', len(enabled), 'groups across', len({g['base'] for g in enabled.values()}), 'sites')
print('Pending', ', '.join(pending))
