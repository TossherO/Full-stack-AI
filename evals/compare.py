"""Compare two local JSON reports by case ID. Python 3.10+, standard library."""
import json
import sys
from pathlib import Path


def rows(name):
    report = json.loads(Path(name).read_text(encoding='utf-8'))
    items = report['rows']
    by_id = {row['id']: row for row in items}
    if not items or len(items) != len(by_id):
        raise ValueError('题号重复或结果为空')
    for key, row in by_id.items():
        if not isinstance(row.get('truth'), list) or len(row['truth']) != row['required']:
            raise ValueError('缺少完整标注坐标，请用当前版本重新生成报告 ' + key)
        if not isinstance(row.get('ok'), bool):
            raise ValueError('缺少布尔判分 ' + key)
    return by_id


def compare(old, new):
    if old.keys() != new.keys():
        raise ValueError('题号集合不相同')
    changed = {'wins': [], 'losses': [], 'changed_quotes': [], 'both_failed': []}
    for key in old:
        a, b = old[key], new[key]
        if a['question'] != b['question'] or a['required'] != b['required']:
            raise ValueError('题目或证据数量已变更 ' + key)
        if a['truth'] != b['truth']:
            raise ValueError('证据标注坐标或顺序已变更 ' + key)
        if a['ok'] != b['ok']:
            changed['wins' if b['ok'] else 'losses'].append(key)
        elif not b['ok']:
            changed['both_failed'].append(key)
        if a['refs'] != b['refs']:
            changed['changed_quotes'].append(key)
    return changed


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit('python3 evals/compare.py before.json after.json')
    print(json.dumps(compare(rows(sys.argv[1]), rows(sys.argv[2])), indent=2))
