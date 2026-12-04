import asyncio

from fastapi import APIRouter, Body, Depends, HTTPException, status
from langchain_openai import ChatOpenAI
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import user_id
from app.core.config import settings
from app.core.db import get_db
from app.models.document import Document
from app.rag.store import search

router = APIRouter()


def _answer(query: str, sources: list[tuple[str, str]]) -> str:
    context = "\n\n".join(f"[{name}]\n{text}" for name, text in sources)
    llm = ChatOpenAI(
        model="deepseek-chat",
        openai_api_key=settings.deepseek_api_key,
        openai_api_base=settings.deepseek_base_url,
        temperature=0,
    )
    message = llm.invoke(
        [
            (
                "system",
                "你是个人文档库的助手。只根据给出的资料回答。资料里没有的，就说这些文件里没有提到，不要补充资料以外的内容。用提问所用的语言回答，简洁一些。",
            ),
            ("human", f"资料：\n{context}\n\n问题：{query}"),
        ]
    )
    content = message.content
    return content if isinstance(content, str) else str(content)


@router.post("")
async def ask(
    query: str = Body(embed=True),
    owner_id: int = Depends(user_id),
    session: AsyncSession = Depends(get_db),
):
    text = query.strip()
    if not text:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="EMPTY_QUERY")
    result = await session.execute(
        select(Document).where(
            or_(Document.owner_id == owner_id, Document.is_public.is_(True)),
            Document.vector_status == "ready",
        )
    )
    rows = result.scalars().all()
    names = {row.id: row.filename for row in rows}
    try:
        hits = await asyncio.to_thread(search, text, list(names))
    except Exception:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="CHAT_UNAVAILABLE")
    sources = [(names[doc_id], chunk) for doc_id, chunk in hits if doc_id in names]
    if not sources:
        return {"answer": "", "sources": []}
    try:
        answer = await asyncio.to_thread(_answer, text, sources)
    except Exception:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="CHAT_UNAVAILABLE")
    return {
        "answer": answer,
        "sources": [{"filename": name, "text": chunk} for name, chunk in sources],
    }
