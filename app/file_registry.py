import hashlib
import json
from pathlib import Path
from .config import INGESTED_FILES_REGISTRY

def load_registry(registry_path: Path = INGESTED_FILES_REGISTRY) -> dict :
    if not registry_path.exists():
        return {}
    with open(registry_path , 'r') as f :
        return json.load(f)


def save_registry(registry: dict, registry_path: Path = INGESTED_FILES_REGISTRY) :
    registry_path.parent.mkdir(parents=True, exist_ok=True)
    with open(registry_path , 'w') as f:
        json.dump(registry , f , indent=2)


def compute_hash(file_path: Path) -> str:
    h = hashlib.md5()
    with open(file_path , 'rb') as f:
        for chunk in iter(lambda: f.read(8192) , b''):
            h.update(chunk)
    return h.hexdigest() 


def is_already_ingested(file_path : Path, registry_path: Path = INGESTED_FILES_REGISTRY) -> bool :
    registry = load_registry(registry_path)
    file_hash = compute_hash(file_path)
    return file_hash in registry.values()


def mark_as_ingested(file_path: Path, registry_path: Path = INGESTED_FILES_REGISTRY) :
    registry = load_registry(registry_path)
    file_hash = compute_hash(file_path)
    registry[file_path.name] = file_hash
    save_registry(registry, registry_path)


def remove_from_registry(file_name: str, registry_path: Path = INGESTED_FILES_REGISTRY) -> bool:
    """Removes a file entry from the registry by name. Returns True if it was present."""
    registry = load_registry(registry_path)
    if file_name in registry:
        del registry[file_name]
        save_registry(registry, registry_path)
        return True
    return False

