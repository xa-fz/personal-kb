# 写入向量库

from chromadb import PersistentClient
from chromadb.utils.embedding_functions import DefaultEmbeddingFunction

from app.core.config import settings

_COLLECTION = "docs"

# 获取集合
def _collection():
    client = PersistentClient(path=settings.chroma_dir)
    return client.get_or_create_collection(
        name=_COLLECTION,
        embedding_function=DefaultEmbeddingFunction(),
    )

def delete_chunks(doc_id: int) -> None:
    _collection().delete(where={"doc_id": doc_id})


# 写入向量库
def upsert_chunks(doc_id: int, chunks: list[str]) -> None:
    col = _collection()
    col.delete(where={"doc_id": doc_id})
    ids = [f"{doc_id}-{i}" for i in range(len(chunks))]
    metadatas = [{"doc_id": doc_id} for _ in chunks]    
    print(f"[rag] upsert doc={doc_id} chunks={len(chunks)}")
    col.upsert(ids=ids, documents=chunks, metadatas=metadatas)
    print(f"[rag] upsert done doc={doc_id}")

# 在指定文档里查相近片段，返回 (doc_id, 原文)
def search(query: str, doc_ids: list[int], k: int = 3) -> list[tuple[int, str]]:
    if not doc_ids:
        return []
    col = _collection()
    stored = col.get(where={"doc_id": {"$in": doc_ids}})["ids"]
    if not stored:
        return []
    found = col.query(
        query_texts=[query],
        n_results=min(k, len(stored)),
        where={"doc_id": {"$in": doc_ids}},
    )
    docs = (found["documents"] or [[]])[0] or []
    metas = (found["metadatas"] or [[]])[0] or []
    hits: list[tuple[int, str]] = []
    for text, meta in zip(docs, metas):
        if text and meta and meta.get("doc_id") is not None:
            hits.append((int(meta["doc_id"]), text))
    return hits