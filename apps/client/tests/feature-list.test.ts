/**
 * Garde-fou du backlog TDD : valide `feature_list.json` (et prouve que le
 * runner fonctionne). À exécuter avant de démarrer une nouvelle feature.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

interface Feature {
  id: string;
  name: string;
  status: 'pending' | 'in_progress' | 'done' | 'blocked';
  dependsOn: string[];
  evidence: string;
  testedAt: string | null;
}

interface FeatureList {
  project: string;
  features: Feature[];
}

const here = dirname(fileURLToPath(import.meta.url));
const list = JSON.parse(
  readFileSync(join(here, '..', 'feature_list.json'), 'utf8')
) as FeatureList;

test('feature_list.json : identifiants uniques', () => {
  const ids = list.features.map((f) => f.id);
  assert.equal(new Set(ids).size, ids.length, 'des identifiants sont dupliqués');
});

test('feature_list.json : statuts valides', () => {
  const allowed = new Set(['pending', 'in_progress', 'done', 'blocked']);
  for (const feature of list.features) {
    assert.ok(
      allowed.has(feature.status),
      `${feature.id} : statut inconnu « ${feature.status} »`
    );
  }
});

test('feature_list.json : dependsOn est un tableau de chaînes', () => {
  for (const feature of list.features) {
    assert.ok(
      Array.isArray(feature.dependsOn),
      `${feature.id} : dependsOn doit être un tableau`
    );
    for (const dep of feature.dependsOn) {
      assert.equal(typeof dep, 'string', `${feature.id} : dépendance non textuelle`);
    }
  }
});

test('feature_list.json : testedAt cohérent avec le statut', () => {
  for (const feature of list.features) {
    if (feature.status === 'done') {
      assert.ok(feature.testedAt, `${feature.id} : statut done sans testedAt`);
    } else if (feature.status === 'pending') {
      assert.equal(feature.testedAt, null, `${feature.id} : pending avec testedAt`);
    }
  }
});
