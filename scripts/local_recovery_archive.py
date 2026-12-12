"""Validate a private, paired owned-local recovery packet without extracting it.

The caller retains sealSha256 outside the packet and validates immediately before
restore. This checks artifact integrity and archive structure; only pg_restore
against an owned disposable database can establish a usable PostgreSQL backup.
Returned storage paths/metadata belong to the private receipt, not public logs.
"""
from contextlib import contextmanager
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import tarfile


MAX_DATABASE_BYTES = 256 * 1024 * 1024
MAX_STORAGE_TAR_BYTES = 256 * 1024 * 1024
MAX_STORAGE_MEMBER_BYTES = 64 * 1024 * 1024
MAX_STORAGE_UNCOMPRESSED_BYTES = 256 * 1024 * 1024
MAX_STORAGE_ENTRIES = 10000
MAX_MANIFEST_BYTES = 64 * 1024
MAX_PATH_BYTES = 1024
CHUNK_BYTES = 64 * 1024
FILES = ('database.dump', 'storage.tar')
HASH = re.compile(r'[a-f0-9]{64}\Z')
SOURCE = re.compile(r'[A-Za-z0-9][A-Za-z0-9._:/-]{0,199}\Z')


class ArchiveRefusal(ValueError):
    """A fixed, non-sensitive refusal code; never includes archive contents."""


def _require(condition, code):
    if not condition:
        raise ArchiveRefusal(code)


def _canonical(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':'),
                      ensure_ascii=True, allow_nan=False).encode('ascii')


def _sha(value):
    return hashlib.sha256(value).hexdigest()


def _unique_object(pairs):
    result = {}
    for key, value in pairs:
        _require(key not in result, 'duplicate_manifest_key')
        result[key] = value
    return result


def _directory(directory, expected_names):
    path = Path(directory)
    try:
        info = path.lstat()
        _require(stat.S_ISDIR(info.st_mode) and not path.is_symlink(), 'packet_directory_required')
        _require({entry.name for entry in path.iterdir()} == set(expected_names), 'packet_files_mismatch')
    except ArchiveRefusal:
        raise
    except OSError:
        raise ArchiveRefusal('packet_directory_unavailable') from None
    return path


@contextmanager
def _regular(path, maximum):
    handle = None
    try:
        before = Path(path).lstat()
        _require(stat.S_ISREG(before.st_mode), 'packet_regular_file_required')
        _require(before.st_nlink == 1, 'packet_hardlink_refused')
        _require(0 < before.st_size <= maximum, 'packet_file_size_limit')
        descriptor = os.open(path, os.O_RDONLY | getattr(os, 'O_NOFOLLOW', 0))
        handle = os.fdopen(descriptor, 'rb')
        opened = os.fstat(handle.fileno())
        _require((before.st_dev, before.st_ino) == (opened.st_dev, opened.st_ino)
                 and stat.S_ISREG(opened.st_mode), 'packet_file_changed')
        yield handle, opened
        after = os.fstat(handle.fileno())
        identity = lambda value: (value.st_dev, value.st_ino, value.st_size,
                                  value.st_mtime_ns, value.st_ctime_ns)
        _require(identity(opened) == identity(after), 'packet_file_changed')
    except ArchiveRefusal:
        raise
    except (OSError, ValueError):
        raise ArchiveRefusal('packet_file_unavailable') from None
    finally:
        if handle is not None:
            handle.close()


def _file_record(path, maximum, header=None):
    digest, size = hashlib.sha256(), 0
    with _regular(path, maximum) as (handle, info):
        if header is not None:
            _require(handle.read(len(header)) == header, 'database_custom_dump_required')
            handle.seek(0)
        for chunk in iter(lambda: handle.read(CHUNK_BYTES), b''):
            size += len(chunk)
            _require(size <= maximum, 'packet_file_size_limit')
            digest.update(chunk)
        _require(size == info.st_size, 'packet_file_changed')
    return {'bytes': size, 'sha256': digest.hexdigest()}


def _tar_path(name, directory):
    _require(isinstance(name, str) and bool(name), 'storage_path_invalid')
    _require('\x00' not in name and '\\' not in name and not name.startswith('/')
             and re.match(r'^[A-Za-z]:', name) is None, 'storage_path_invalid')
    try:
        _require(len(name.encode('utf-8')) <= MAX_PATH_BYTES, 'storage_path_limit')
    except UnicodeError:
        raise ArchiveRefusal('storage_path_invalid') from None
    parts = name.split('/')
    _require('..' not in parts, 'storage_path_traversal')
    canonical = '/'.join(part for part in parts if part not in ('', '.'))
    _require(bool(canonical) or directory, 'storage_path_invalid')
    return canonical or '.'


def _tar_header_paths(header):
    # Tar's C-string fields have NUL padding. Python otherwise silently drops
    # nonzero name bytes after the first NUL, hiding the supplied invalid path.
    _require(len(header) == 512, 'storage_tar_invalid')
    # Only POSIX ustar/PAX use bytes 345:500 as a path prefix. GNU headers
    # reuse that region for other metadata and must not be treated as a path.
    fields = [header[:100]]
    if header[257:263] == b'ustar\x00':
        fields.append(header[345:500])
    for field in fields:
        if b'\x00' in field:
            _require(not any(field[field.index(b'\x00') + 1:]), 'storage_path_invalid')


def _tar_preflight(handle, archive_bytes):
    # PAX/GNU extended headers are read before tarfile yields a member. Bound
    # their declared sizes too, before the parser can allocate/read a payload.
    offset, headers = 0, 0
    while offset + 512 <= archive_bytes:
        handle.seek(offset)
        header = handle.read(512)
        if not any(header):
            _require(archive_bytes - offset >= 1024, 'storage_tar_end_required')
            handle.seek(offset)
            for chunk in iter(lambda: handle.read(CHUNK_BYTES), b''):
                _require(not any(chunk), 'storage_tar_trailing_payload')
            handle.seek(0)
            return
        headers += 1
        _require(headers <= MAX_STORAGE_ENTRIES * 3 + 32, 'storage_header_limit')
        _tar_header_paths(header)
        member = tarfile.TarInfo.frombuf(header, encoding='utf-8', errors='surrogateescape')
        _require(member.isdir() or member.isreg() or member.type in
                 (tarfile.XHDTYPE, tarfile.XGLTYPE, tarfile.GNUTYPE_LONGNAME),
                 'storage_member_type_refused')
        _require(type(member.size) is int and 0 <= member.size <= MAX_STORAGE_MEMBER_BYTES,
                 'storage_member_size_limit')
        offset += 512 + ((member.size + 511) // 512) * 512
        _require(offset <= archive_bytes, 'storage_member_truncated')
    raise ArchiveRefusal('storage_tar_end_required')


def inspect_storage_tar(path):
    """Return sorted private tree metadata and its deterministic digest.

    mtime, tar ordering and padding do not affect tree equality. File bytes,
    directory/file kind, canonical path, permissions and numeric ownership do.
    No extraction or content decoding is performed.
    """
    entries, seen, total = [], {}, 0
    try:
        with _regular(path, MAX_STORAGE_TAR_BYTES) as (handle, info):
            _require(info.st_size % 512 == 0, 'storage_tar_alignment')
            _tar_preflight(handle, info.st_size)
            with tarfile.open(fileobj=handle, mode='r:') as archive:
                for member in archive:
                    _require(len(entries) < MAX_STORAGE_ENTRIES, 'storage_entry_limit')
                    _require(member.isdir() or member.isreg(), 'storage_member_type_refused')
                    _require(not member.issparse(), 'storage_sparse_refused')
                    name = _tar_path(member.name, member.isdir())
                    _require(name not in seen, 'storage_duplicate_path')
                    _require(type(member.size) is int and member.size >= 0, 'storage_member_size_invalid')
                    _require(member.size <= MAX_STORAGE_MEMBER_BYTES, 'storage_member_size_limit')
                    _require(not member.isdir() or member.size == 0, 'storage_directory_payload_refused')
                    for value in (member.uid, member.gid):
                        _require(type(value) is int and 0 <= value <= 2147483647,
                                 'storage_owner_invalid')
                    _require(type(member.mode) is int and 0 <= member.mode <= 0o7777,
                             'storage_mode_invalid')
                    digest = None
                    if member.isreg():
                        total += member.size
                        _require(total <= MAX_STORAGE_UNCOMPRESSED_BYTES, 'storage_uncompressed_limit')
                        stream = archive.extractfile(member)
                        _require(stream is not None, 'storage_member_unreadable')
                        hashed, count = hashlib.sha256(), 0
                        with stream:
                            for chunk in iter(lambda: stream.read(CHUNK_BYTES), b''):
                                count += len(chunk)
                                _require(count <= member.size, 'storage_member_size_invalid')
                                hashed.update(chunk)
                        _require(count == member.size, 'storage_member_truncated')
                        digest = hashed.hexdigest()
                    kind = 'directory' if member.isdir() else 'file'
                    seen[name] = kind
                    entries.append({'path': name, 'kind': kind, 'bytes': member.size,
                                    'sha256': digest, 'uid': member.uid, 'gid': member.gid,
                                    'mode': member.mode})
                end = archive.offset
            # Ignore no hidden second archive or nonzero bytes after its end.
            _require(info.st_size - end >= 1024, 'storage_tar_end_required')
            handle.seek(end)
            for chunk in iter(lambda: handle.read(CHUNK_BYTES), b''):
                _require(not any(chunk), 'storage_tar_trailing_payload')
    except ArchiveRefusal:
        raise
    except (tarfile.TarError, OSError, EOFError, UnicodeError, ValueError, OverflowError):
        raise ArchiveRefusal('storage_tar_invalid') from None
    for name in seen:
        parts = name.split('/')
        for length in range(1, len(parts)):
            _require(seen.get('/'.join(parts[:length])) != 'file', 'storage_parent_file_collision')
    entries.sort(key=lambda entry: entry['path'])
    return {'storageEntries': entries, 'storageTreeSha256': _sha(_canonical(entries)),
            'storageEntryCount': len(entries), 'storageUncompressedBytes': total}


def _records(directory):
    files = {'database.dump': _file_record(directory / 'database.dump', MAX_DATABASE_BYTES, b'PGDMP'),
             'storage.tar': _file_record(directory / 'storage.tar', MAX_STORAGE_TAR_BYTES)}
    storage = inspect_storage_tar(directory / 'storage.tar')
    _require(_file_record(directory / 'storage.tar', MAX_STORAGE_TAR_BYTES) == files['storage.tar'],
             'packet_file_changed')
    return files, storage


def _metadata(manifest, seal, storage):
    return {'formatVersion': 1, 'sourceId': manifest['sourceId'],
            'sealSha256': seal, 'files': manifest['files'], **storage}


def _manifest_shape(manifest):
    _require(isinstance(manifest, dict) and set(manifest) ==
             {'formatVersion', 'sourceId', 'files', 'storage'}, 'manifest_fields_invalid')
    _require(type(manifest['formatVersion']) is int and manifest['formatVersion'] == 1,
             'manifest_version_invalid')
    _require(isinstance(manifest['sourceId'], str) and SOURCE.fullmatch(manifest['sourceId']) is not None,
             'source_id_invalid')
    _require(isinstance(manifest['files'], dict) and set(manifest['files']) == set(FILES),
             'manifest_files_invalid')
    for name, maximum in (('database.dump', MAX_DATABASE_BYTES), ('storage.tar', MAX_STORAGE_TAR_BYTES)):
        record = manifest['files'][name]
        _require(isinstance(record, dict) and set(record) == {'bytes', 'sha256'}, 'manifest_file_record_invalid')
        _require(type(record['bytes']) is int and 0 < record['bytes'] <= maximum,
                 'manifest_file_record_invalid')
        _require(isinstance(record['sha256'], str) and HASH.fullmatch(record['sha256']) is not None,
                 'manifest_file_record_invalid')
    storage = manifest['storage']
    _require(isinstance(storage, dict) and set(storage) ==
             {'entryCount', 'uncompressedBytes', 'treeSha256'}, 'manifest_storage_invalid')
    _require(type(storage['entryCount']) is int and 0 <= storage['entryCount'] <= MAX_STORAGE_ENTRIES
             and type(storage['uncompressedBytes']) is int
             and 0 <= storage['uncompressedBytes'] <= MAX_STORAGE_UNCOMPRESSED_BYTES
             and isinstance(storage['treeSha256'], str) and HASH.fullmatch(storage['treeSha256']) is not None,
             'manifest_storage_invalid')


def seal_packet(directory, source_id):
    """Seal exactly two artifacts; refuses to overwrite an existing manifest."""
    _require(isinstance(source_id, str) and SOURCE.fullmatch(source_id) is not None,
             'source_id_invalid')
    directory = _directory(directory, FILES)
    files, storage = _records(directory)
    manifest = {'formatVersion': 1, 'sourceId': source_id, 'files': files,
                'storage': {'entryCount': storage['storageEntryCount'],
                            'uncompressedBytes': storage['storageUncompressedBytes'],
                            'treeSha256': storage['storageTreeSha256']}}
    data = _canonical(manifest) + b'\n'
    _require(len(data) <= MAX_MANIFEST_BYTES, 'manifest_size_limit')
    try:
        descriptor = os.open(directory / 'manifest.json', os.O_WRONLY | os.O_CREAT | os.O_EXCL
                             | getattr(os, 'O_NOFOLLOW', 0), 0o600)
        with os.fdopen(descriptor, 'wb') as handle:
            handle.write(data)
            handle.flush()
            os.fsync(handle.fileno())
    except OSError:
        raise ArchiveRefusal('manifest_write_refused') from None
    return _metadata(manifest, _sha(data), storage)


def validate_packet(directory, expected_seal):
    """Verify the independently retained seal and the complete artifact pair."""
    _require(isinstance(expected_seal, str) and HASH.fullmatch(expected_seal) is not None,
             'expected_seal_invalid')
    directory = _directory(directory, (*FILES, 'manifest.json'))
    with _regular(directory / 'manifest.json', MAX_MANIFEST_BYTES) as (handle, _):
        data = handle.read(MAX_MANIFEST_BYTES + 1)
    _require(len(data) <= MAX_MANIFEST_BYTES, 'manifest_size_limit')
    _require(_sha(data) == expected_seal, 'manifest_seal_mismatch')
    try:
        manifest = json.loads(data, object_pairs_hook=_unique_object)
    except ArchiveRefusal:
        raise
    except (UnicodeError, ValueError):
        raise ArchiveRefusal('manifest_json_invalid') from None
    _manifest_shape(manifest)
    _require(data == _canonical(manifest) + b'\n', 'manifest_canonical_form_required')
    files, storage = _records(directory)
    _require(manifest['files'] == files, 'artifact_digest_mismatch')
    _require(manifest['storage'] == {'entryCount': storage['storageEntryCount'],
             'uncompressedBytes': storage['storageUncompressedBytes'],
             'treeSha256': storage['storageTreeSha256']}, 'storage_manifest_mismatch')
    return _metadata(manifest, expected_seal, storage)
