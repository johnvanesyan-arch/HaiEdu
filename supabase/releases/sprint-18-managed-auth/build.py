#!/usr/bin/env python3
"""Reproduce/check the reviewed release SQL. No database or deployment access.

Acceptance hashes are frozen reviewed inputs, never values discovered from a
target. This compiler only joins the exact wrapper and twelve pinned sources.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
TOKEN = b'{{PINNED_SOURCE_INPUTS_V1}}'


def require(condition, code):
    if not condition:
        raise ValueError(code)


def digest(value):
    return hashlib.sha256(value).hexdigest()


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        require(key not in result, 'release_duplicate_manifest_key')
        result[key] = value
    return result


def read_relative(base, name):
    path = Path(name)
    require(not path.is_absolute() and '..' not in path.parts, 'release_external_path')
    target = base / path
    require(target.is_file() and target.resolve().is_relative_to(base.resolve()),
            'release_missing_or_external_file:' + name)
    return target.read_bytes()


def build():
    manifest = json.loads((HERE / 'manifest.json').read_text(), object_pairs_hook=unique_object)
    require(manifest['formatVersion'] == 1, 'release_manifest_version')
    require(manifest['profileId'] == 'haiedu-curriculum-transition-managed-auth-origin-v1',
            'release_profile_mismatch')
    for path, expected in manifest['sourcePins'].items():
        require(digest(read_relative(ROOT, path)) == expected, 'release_source_drift:' + path)
    compiler = manifest['compiler']
    require(digest(read_relative(ROOT, compiler['path'])) == compiler['sha256'],
            'release_compiler_drift')
    inputs = manifest['sourceInputs']
    require(len(inputs) == 12 and inputs[6]['path'] ==
            'supabase/proposals/curriculum-transition/managed-auth-transition.sql',
            'release_input_order_mismatch')
    source = []
    for row in inputs:
        raw = read_relative(ROOT, row['path'])
        require(digest(raw) == row['sha256'] and len(raw) == row['bytes'],
                'release_input_drift:' + row['path'])
        source.append(b'\n-- exact source ' + row['path'].encode('ascii') + b' sha256=' +
                      row['sha256'].encode('ascii') + b'\n' + raw + b'\n')
    artifacts = manifest['artifacts']
    for name, record in artifacts.items():
        if name == 'forward.sql':
            continue
        raw = read_relative(HERE, name)
        require(digest(raw) == record['sha256'] and len(raw) == record['bytes'],
                'release_artifact_drift:' + name)
    template = read_relative(HERE, 'forward.template.sql')
    require(template.count(TOKEN) == 1, 'release_template_token_mismatch')
    generated = template.replace(TOKEN, b''.join(source), 1)
    expected = artifacts['forward.sql']
    require(digest(generated) == expected['sha256'] and len(generated) == expected['bytes'],
            'release_generated_sql_differs_from_qualified_bytes')
    require(len(generated) < 1_000_000, 'release_query_transport_limit')
    qualification = json.loads(read_relative(HERE, 'qualification.json'), object_pairs_hook=unique_object)
    binding = manifest['qualification']
    require(qualification['passed'] and qualification['qualificationComplete'] and
            qualification['ownedCleanupVerified'] and len(qualification['checks']) == 11,
            'release_qualification_incomplete')
    require(qualification['packageFiles']['manifest.json'] == binding['qualifiedScratchManifestSha256'],
            'release_qualification_manifest_binding_mismatch')
    require(qualification['packageFiles']['forward.sql'] == expected['sha256'] and
            qualification['packageFiles']['preflight-read-only.sql'] ==
            artifacts['preflight-read-only.sql']['sha256'], 'release_qualification_sql_binding_mismatch')
    acceptance = manifest['acceptance']
    require(qualification['beforeScopeDigest'] == acceptance['beforeScopeSha256'] and
            qualification['afterScopeDigest'] == acceptance['managedAfterScopeSha256'],
            'release_acceptance_hash_binding_mismatch')
    require(not qualification['productionTouched'] and not qualification['hostedTargetTouched'] and
            not qualification['githubActionsTriggered'], 'release_qualification_scope_mismatch')
    diagnostic = json.loads(read_relative(HERE, 'single-statement-qualification.json'),
                            object_pairs_hook=unique_object)
    require(diagnostic['wrapper']['sha256'] ==
            artifacts['single-statement-scope-fingerprint.sql']['sha256'] and
            diagnostic['finalResult']['passed'] and diagnostic['finalResult']['checks'] == 6 and
            diagnostic['finalResult']['cleanup'], 'release_diagnostic_qualification_mismatch')
    return generated, expected


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    generated, expected = build()
    if args.check:
        require(read_relative(HERE, 'forward.sql') == generated, 'release_forward_artifact_drift')
    else:
        (HERE / 'forward.sql').write_bytes(generated)
    print('Managed Auth release SQL ' + ('current' if args.check else 'reproduced') +
          ': ' + str(expected['bytes']) + ' bytes; sha256=' + expected['sha256'] +
          '. Static source validation only; no database operation.')


if __name__ == '__main__':
    main()
