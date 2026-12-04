# 切分：把字符串切片，保留完整单词

from pathlib import Path

from app.rag.load import load_text
from app.rag.store import upsert_chunks

_CHUNK = 800
_OVERLAP = 120

def split_str(text: str) -> list[str]:
    chunks: list[str] = []
    step = _CHUNK - _OVERLAP
    for start in range(0, len(text), step):
        piece = text[start: start + _CHUNK].strip()
        if piece:
            chunks.append(piece)
        if start + _CHUNK >= len(text):
            break
    return chunks


def index_document(doc_id: int, path: Path) -> None:
    if not path.is_file() or path.stat().st_size == 0:
        raise ValueError("EMPTY_FILE")
    text = load_text(path)
    chunks = split_str(text)
    if not chunks:
        raise ValueError("EMPTY_CHUNKS")
    upsert_chunks(doc_id, chunks)
