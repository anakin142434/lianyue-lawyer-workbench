"""Exclusive, atomic publication. Never overwrite an input or existing result (F01)."""
import os
import tempfile
from pathlib import Path
from contextlib import contextmanager


def check_output(path, inputs=()):
    target = Path(path).expanduser().resolve()
    for source in inputs:
        if source and target == Path(source).expanduser().resolve():
            raise ValueError(f'输出不得与输入相同: {target} [F01]')
        if source and target.exists() and Path(source).exists() and os.path.samefile(target, source):
            raise ValueError(f'输出与输入指向同一文件: {target} [F01]')
    if target.exists():
        raise FileExistsError(f'输出已存在，请使用新文件名: {target} [F01]')
    return target


def preflight(paths, inputs=()):
    targets = [check_output(p, inputs) for p in paths]
    if len(set(targets)) != len(targets):
        raise ValueError('多个产物不得使用同一输出路径 [F01]')
    return targets


@contextmanager
def atomic_output(path, inputs=()):
    target = check_output(path, inputs)
    target.parent.mkdir(parents=True, exist_ok=True)
    fd, temp = tempfile.mkstemp(prefix='.contract-review-', suffix=target.suffix, dir=target.parent)
    os.close(fd)
    try:
        yield temp
        # Same filesystem hard link is atomic and fails if another writer won the name.
        # Fail closed on unsupported filesystems; never fall back to os.replace.
        os.link(temp, target)
    finally:
        if os.path.exists(temp):
            os.unlink(temp)


def write_text(path, text, inputs=(), encoding='utf-8'):
    with atomic_output(path, inputs) as temp:
        with open(temp, 'w', encoding=encoding, newline='') as stream:
            stream.write(text)
    return str(Path(path).resolve())


def publish_bundle(staged, inputs=()):
    """Publish pre-rendered artifacts, rolling back only this call's unchanged outputs."""
    import shutil
    from document_model import file_hash
    preflight(list(staged),inputs)
    published=[]
    try:
        for target,source in staged.items():
            digest=file_hash(source)
            with atomic_output(target,inputs) as temporary:
                shutil.copyfile(source,temporary)
            published.append((target,digest))
    except Exception:
        for target,digest in published:
            if Path(target).is_file() and file_hash(target)==digest:
                Path(target).unlink()
        raise
