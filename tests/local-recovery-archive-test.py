"""Focused stdlib-only recovery-packet integrity and tar refusal controls."""
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import tarfile
import tempfile
import unittest
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location('local_recovery_archive', ROOT / 'scripts/local_recovery_archive.py')
archive = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(archive)


class RecoveryArchiveTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory(prefix='haiedu-archive-control-')
        self.root = Path(self.temporary.name)
        self.addCleanup(self.temporary.cleanup)

    def storage(self, records=None, target=None):
        target = target or self.root / 'storage.tar'
        records = records if records is not None else [('objects', None), ('objects/file.bin', b'private fixture bytes')]
        with tarfile.open(target, 'w', format=tarfile.PAX_FORMAT) as output:
            for name, data, *kind in records:
                member = tarfile.TarInfo(name)
                member.uid, member.gid, member.mode = 1000, 1001, 0o750 if data is None else 0o640
                member.type = kind[0] if kind else tarfile.DIRTYPE if data is None else tarfile.REGTYPE
                if member.islnk() or member.issym():
                    member.linkname = '../outside'
                member.size = len(data) if data is not None and member.isreg() else 0
                output.addfile(member, io.BytesIO(data) if member.isreg() else None)
        return target

    def packet(self, records=None):
        (self.root / 'database.dump').write_bytes(b'PGDMP\x01\x00synthetic-custom-format-control')
        self.storage(records)
        return archive.seal_packet(self.root, 'd4052ce:owned-run/123')

    def refuse(self, code, function, *args):
        with self.assertRaises(archive.ArchiveRefusal) as caught:
            function(*args)
        self.assertEqual(str(caught.exception), code)

    def test_paired_round_trip_and_tree_metadata(self):
        sealed = self.packet()
        self.assertEqual(archive.validate_packet(self.root, sealed['sealSha256']), sealed)
        self.assertEqual(sealed['storageEntryCount'], 2)
        member = sealed['storageEntries'][1]
        self.assertEqual((member['path'], member['uid'], member['gid'], member['mode']),
                         ('objects/file.bin', 1000, 1001, 0o640))
        self.assertEqual(member['sha256'], hashlib.sha256(b'private fixture bytes').hexdigest())
        self.assertNotIn('private fixture bytes', json.dumps(sealed))
        self.assertEqual((self.root / 'manifest.json').stat().st_mode & 0o777, 0o600)

    def test_tree_equality_ignores_archive_order_and_timestamp(self):
        first = self.storage()
        second = self.root / 'second.tar'
        self.storage([('objects/file.bin', b'private fixture bytes'), ('objects', None)], second)
        self.assertEqual(archive.inspect_storage_tar(first), archive.inspect_storage_tar(second))

    def test_posix_and_gnu_regular_archives_are_supported(self):
        expected = None
        for format_value in (tarfile.USTAR_FORMAT, tarfile.GNU_FORMAT, tarfile.PAX_FORMAT):
            path = self.root / 'storage.tar'
            with tarfile.open(path, 'w', format=format_value) as output:
                member = tarfile.TarInfo('objects/' + 'a' * 95)
                member.size, member.uid, member.gid, member.mode = 1, 1000, 1001, 0o640
                output.addfile(member, io.BytesIO(b'x'))
            actual = archive.inspect_storage_tar(path)
            if expected is None:
                expected = actual
            self.assertEqual(actual, expected)

    def test_database_corruption_is_refused(self):
        sealed = self.packet()
        with (self.root / 'database.dump').open('ab') as output:
            output.write(b'changed')
        self.refuse('artifact_digest_mismatch', archive.validate_packet, self.root, sealed['sealSha256'])

    def test_storage_corruption_is_refused(self):
        sealed = self.packet()
        self.storage([('different.bin', b'changed')])
        self.refuse('artifact_digest_mismatch', archive.validate_packet, self.root, sealed['sealSha256'])

    def test_missing_pair_and_unexpected_file_are_refused(self):
        sealed = self.packet()
        (self.root / 'database.dump').unlink()
        self.refuse('packet_files_mismatch', archive.validate_packet, self.root, sealed['sealSha256'])
        (self.root / 'database.dump').write_bytes(b'PGDMPdata')
        (self.root / 'unexpected').write_text('x')
        self.refuse('packet_files_mismatch', archive.validate_packet, self.root, sealed['sealSha256'])

    def test_seal_mismatch_and_manifest_tamper_are_refused(self):
        sealed = self.packet()
        self.refuse('manifest_seal_mismatch', archive.validate_packet, self.root, '0' * 64)
        manifest = self.root / 'manifest.json'
        manifest.write_bytes(manifest.read_bytes().replace(b'owned-run', b'other-run'))
        self.refuse('manifest_seal_mismatch', archive.validate_packet, self.root, sealed['sealSha256'])

    def test_no_accidental_reseal_and_source_id_is_bounded(self):
        self.packet()
        self.refuse('packet_files_mismatch', archive.seal_packet, self.root, 'another-run')
        self.refuse('source_id_invalid', archive.seal_packet, self.root, 'x' * 201)

    def test_non_custom_dump_is_refused(self):
        (self.root / 'database.dump').write_bytes(b'plain SQL is not a custom dump')
        self.storage()
        self.refuse('database_custom_dump_required', archive.seal_packet, self.root, 'owned-run')

    def test_packet_symlink_and_hardlink_are_refused(self):
        sealed = self.packet()
        dump = self.root / 'database.dump'
        target = self.root / 'actual.dump'
        dump.rename(target)
        dump.symlink_to(target)
        # No extra filename is admitted just to exercise the symlink refusal.
        outside = self.root.parent / (self.root.name + '-outside')
        target.rename(outside)
        self.addCleanup(lambda: outside.unlink(missing_ok=True))
        dump.unlink(); dump.symlink_to(outside)
        self.refuse('packet_regular_file_required', archive.validate_packet, self.root, sealed['sealSha256'])
        dump.unlink(); dump.hardlink_to(outside)
        self.refuse('packet_hardlink_refused', archive.validate_packet, self.root, sealed['sealSha256'])

    def test_traversal_absolute_backslash_drive_and_nul_paths_are_refused(self):
        for name in ('../outside', 'safe/../outside', '/absolute', 'safe\\outside', 'C:/outside', 'bad\x00name'):
            with self.subTest(path_kind=name.split('/')[0]):
                self.storage([(name, b'x')])
                with self.assertRaises(archive.ArchiveRefusal):
                    archive.inspect_storage_tar(self.root / 'storage.tar')

    def test_duplicate_canonical_names_are_refused(self):
        self.storage([('objects/file', b'a'), ('./objects//file', b'b')])
        self.refuse('storage_duplicate_path', archive.inspect_storage_tar, self.root / 'storage.tar')

    def test_links_devices_and_fifo_are_refused(self):
        for kind in (tarfile.SYMTYPE, tarfile.LNKTYPE, tarfile.CHRTYPE, tarfile.BLKTYPE, tarfile.FIFOTYPE):
            with self.subTest(kind=kind):
                self.storage([('object', b'', kind)])
                self.refuse('storage_member_type_refused', archive.inspect_storage_tar, self.root / 'storage.tar')

    def test_parent_file_collision_is_refused(self):
        self.storage([('objects/file', b'a'), ('objects', b'b')])
        self.refuse('storage_parent_file_collision', archive.inspect_storage_tar, self.root / 'storage.tar')

    def test_member_count_size_and_total_limits_are_enforced(self):
        self.storage()
        with patch.object(archive, 'MAX_STORAGE_ENTRIES', 1):
            self.refuse('storage_entry_limit', archive.inspect_storage_tar, self.root / 'storage.tar')
        with patch.object(archive, 'MAX_STORAGE_MEMBER_BYTES', 3):
            self.refuse('storage_member_size_limit', archive.inspect_storage_tar, self.root / 'storage.tar')
        with patch.object(archive, 'MAX_STORAGE_UNCOMPRESSED_BYTES', 3):
            self.refuse('storage_uncompressed_limit', archive.inspect_storage_tar, self.root / 'storage.tar')

    def test_artifact_size_limit_is_enforced(self):
        self.packet()
        with patch.object(archive, 'MAX_DATABASE_BYTES', 4):
            self.refuse('manifest_file_record_invalid', archive.validate_packet, self.root,
                        hashlib.sha256((self.root / 'manifest.json').read_bytes()).hexdigest())

    def test_archive_size_and_manifest_size_limits_are_enforced(self):
        self.storage()
        with patch.object(archive, 'MAX_STORAGE_TAR_BYTES', 1024):
            self.refuse('packet_file_size_limit', archive.inspect_storage_tar, self.root / 'storage.tar')
        (self.root / 'database.dump').write_bytes(b'PGDMPdata')
        sealed = archive.seal_packet(self.root, 'source')
        with patch.object(archive, 'MAX_MANIFEST_BYTES', 10):
            self.refuse('packet_file_size_limit', archive.validate_packet, self.root, sealed['sealSha256'])

    def test_manifest_strict_types_and_extra_fields_are_refused(self):
        self.packet()
        path = self.root / 'manifest.json'
        original = json.loads(path.read_bytes())
        for target in ('boolean_count', 'extra_filename', 'extra_metadata'):
            value = json.loads(json.dumps(original))
            if target == 'boolean_count':
                value['storage']['entryCount'] = True
                code = 'manifest_storage_invalid'
            elif target == 'extra_filename':
                value['files']['outside.dump'] = value['files']['database.dump']
                code = 'manifest_files_invalid'
            else:
                value['files']['database.dump']['extra'] = 'refused'
                code = 'manifest_file_record_invalid'
            data = json.dumps(value, sort_keys=True, separators=(',', ':')).encode() + b'\n'
            path.write_bytes(data)
            self.refuse(code, archive.validate_packet, self.root, hashlib.sha256(data).hexdigest())

    def test_truncated_archive_and_missing_end_blocks_are_refused(self):
        path = self.storage()
        original = path.read_bytes()
        path.write_bytes(original[:1025])
        self.refuse('storage_tar_alignment', archive.inspect_storage_tar, path)
        path.write_bytes(original[:1536])
        with self.assertRaises(archive.ArchiveRefusal):
            archive.inspect_storage_tar(path)

    def test_path_limit_and_pax_nul_are_refused(self):
        path = self.storage([('x' * 101, b'x')])
        with patch.object(archive, 'MAX_PATH_BYTES', 100):
            self.refuse('storage_path_limit', archive.inspect_storage_tar, path)
        with tarfile.open(path, 'w', format=tarfile.PAX_FORMAT) as output:
            member = tarfile.TarInfo('safe')
            member.pax_headers = {'path': 'bad\x00name'}
            output.addfile(member, io.BytesIO())
        self.refuse('storage_path_invalid', archive.inspect_storage_tar, path)

    def test_oversized_extension_header_is_refused_before_payload_parse(self):
        path = self.root / 'storage.tar'
        member = tarfile.TarInfo('extended')
        member.type, member.size = tarfile.XHDTYPE, archive.MAX_STORAGE_MEMBER_BYTES + 1
        path.write_bytes(member.tobuf(format=tarfile.USTAR_FORMAT) + b'\x00' * 1024)
        self.refuse('storage_member_size_limit', archive.inspect_storage_tar, path)

    def test_nonzero_trailing_archive_is_refused(self):
        path = self.storage()
        with path.open('ab') as output:
            output.write(b'x' * 512)
        self.refuse('storage_tar_trailing_payload', archive.inspect_storage_tar, path)

    def test_manifest_duplicate_keys_are_refused_even_with_matching_seal(self):
        self.packet()
        path = self.root / 'manifest.json'
        path.write_bytes(b'{"formatVersion":1,"formatVersion":1}\n')
        self.refuse('duplicate_manifest_key', archive.validate_packet, self.root,
                    hashlib.sha256(path.read_bytes()).hexdigest())


if __name__ == '__main__':
    unittest.main(verbosity=2)
