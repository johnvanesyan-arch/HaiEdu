"""Negative controls for accepting local recovery/destruction evidence."""
import importlib.util
from pathlib import Path
import subprocess
import sys
import tempfile
from types import SimpleNamespace
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
spec = importlib.util.spec_from_file_location('rehearsal', ROOT / 'scripts/rehearse-local-recovery.py')
rehearsal = importlib.util.module_from_spec(spec)
spec.loader.exec_module(rehearsal)


class DestructionEvidenceTests(unittest.TestCase):
    def stack(self, code, out='', error=''):
        return {'docker': lambda *args, **kwargs: SimpleNamespace(returncode=code, stdout=out, stderr=error)}

    def test_explicit_missing_network_is_accepted(self):
        rehearsal.require_absent(self.stack(1, error='Error response from daemon: network owned-test not found'),
                                 'network', 'owned-test')

    def test_explicit_missing_volume_is_accepted(self):
        rehearsal.require_absent(self.stack(1, error='Error response from daemon: get owned-test: no such volume'),
                                 'volume', 'owned-test')

    def test_daemon_failure_is_not_destruction(self):
        with self.assertRaises(RuntimeError):
            rehearsal.require_absent(self.stack(1, error='Cannot connect to the Docker daemon'), 'network', 'owned-test')

    def test_permission_failure_is_not_destruction(self):
        with self.assertRaises(RuntimeError):
            rehearsal.require_absent(self.stack(1, error='permission denied'), 'volume', 'owned-test')

    def test_existing_object_is_not_destruction(self):
        with self.assertRaises(RuntimeError):
            rehearsal.require_absent(self.stack(0, out='owned-test'), 'network', 'owned-test')

    def test_empty_success_is_not_explicit_absence(self):
        with self.assertRaises(RuntimeError):
            rehearsal.require_absent(self.stack(0), 'volume', 'owned-test')

    def test_unrelated_lookup_error_is_refused(self):
        with self.assertRaises(RuntimeError):
            rehearsal.require_absent(self.stack(1, error='unknown inspection error'), 'network', 'owned-test')

    def test_external_target_argument_is_rejected_before_output_or_service_creation(self):
        with tempfile.TemporaryDirectory() as temporary:
            evidence = Path(temporary) / 'not-created'
            result = subprocess.run([sys.executable, str(ROOT / 'scripts/rehearse-local-recovery.py'),
                '--evidence-dir', str(evidence), '--dsn', 'postgresql://example.invalid'],
                capture_output=True, text=True, timeout=10)
            self.assertEqual(result.returncode, 2)
            self.assertIn('unrecognized arguments', result.stderr)
            self.assertFalse(evidence.exists())


if __name__ == '__main__':
    unittest.main(verbosity=2)
