import asyncio
import json
from datetime import datetime

from fastapi import APIRouter, Body, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from langchain_openai import ChatOpenAI
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import user_id
from app.core.config import settings
from app.core.db import get_db
from app.models.chat import Chat
from app.models.document import Document
from app.rag.store import search

router = APIRouter()


def _chat_payload(row: Chat) -> dict:
    return {
        "id": row.id,
        "title": row.title,
        "turns": row.turns,
        "updated_at": row.updated_at.isoformat() if row.updated_at else None,
    }


def _sse(payload: dict) -> str:
    return f"data: {json.dumps(payload, ensure_ascii=False)}\n\n"


@router.get("/sessions")
async def list_sessions(owner_id: int = Depends(user_id), session: AsyncSession = Depends(get_db)):
    result = await session.execute(
        select(Chat).where(Chat.owner_id == owner_id).order_by(Chat.updated_at.desc())
    )
    return [_chat_payload(row) for row in result.scalars().all()]


@router.post("/sessions", status_code=status.HTTP_201_CREATED)
async def create_session(owner_id: int = Depends(user_id), session: AsyncSession = Depends(get_db)):
    row = Chat(owner_id=owner_id, title="", turns=[])
    session.add(row)
    await session.commit()
    await session.refresh(row)
    return _chat_payload(row)


@router.delete("/sessions/{chat_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_session(
    chat_id: int,
    owner_id: int = Depends(user_id),
    session: AsyncSession = Depends(get_db),
):
    result = await session.execute(select(Chat).where(Chat.id == chat_id, Chat.owner_id == owner_id))
    row = result.scalar_one_or_none()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="NOT_FOUND")
    await session.delete(row)
    await session.commit()


@router.post("")
async def ask(
    query: str = Body(),
    chat_id: int = Body(),
    owner_id: int = Depends(user_id),
    session: AsyncSession = Depends(get_db),
):
    text = query.strip()
    if not text:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="EMPTY_QUERY")
    result = await session.execute(select(Chat).where(Chat.id == chat_id, Chat.owner_id == owner_id))
    chat = result.scalar_one_or_none()
    if chat is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="NOT_FOUND")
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
    source_rows = [{"filename": name, "text": chunk} for name, chunk in sources]

    async def events():
        yield _sse({"type": "sources", "sources": source_rows})
        parts: list[str] = []
        if sources:
            try:
                llm = ChatOpenAI(
                    model="deepseek-chat",
                    openai_api_key=settings.deepseek_api_key,
                    openai_api_base=settings.deepseek_base_url,
                    temperature=0,
                )
                context = "\n\n".join(f"[{name}]\n{chunk}" for name, chunk in sources)
                async for chunk in llm.astream(
                    [
                        (
                            "system",
                            "你是个人文档库的助手。只根据给出的资料回答。资料里没有的，就说这些文件里没有提到，不要补充资料以外的内容，需要有效区别内容差距过大的文档，这类文档可以忽略，只回答问题相关的内容。用提问所用的语言回答，简洁一些。",
                        ),
                        ("human", f"资料：\n{context}\n\n问题：{text}"),
                    ]
                ):
                    piece = chunk.content if isinstance(chunk.content, str) else ""
                    if piece:
                        parts.append(piece)
                        yield _sse({"type": "token", "text": piece})
            except Exception:
                yield _sse({"type": "error", "detail": "CHAT_UNAVAILABLE"})
                return
        answer = "".join(parts)
        turns = list(chat.turns)
        turns.append({"q": text, "answer": answer, "sources": source_rows})
        chat.turns = turns
        if not chat.title:
            chat.title = text[:24]
        chat.updated_at = datetime.now()
        await session.commit()
        await session.refresh(chat)
        yield _sse({"type": "done", "chat": _chat_payload(chat)})

    return StreamingResponse(events(), media_type="text/event-stream")
