import { fileBlob, request, upload } from '@/components/http/request'

export function registerUser(username: string, password: string) {
  return request<{ id: number; username: string }>('/auth/register', {
    method: 'POST',
    key: 'account_created',
    body: JSON.stringify({ username, password }),
  })
}

export function loginUser(username: string, password: string) {
  return request<{ access_token: string; token_type: string }>('/auth/login', {
    method: 'POST',
    key: 'login',
    body: JSON.stringify({ username, password }),
  })
}

export function logoutUser() {
  return request<{ ok: boolean }>('/auth/logout', {
    method: 'POST',
    key: 'logout',
  })
}

export function listPublicDocuments() {
  return request<{ id: number; filename: string; category: string; summary: string; username: string }[]>('/documents/public')
}

export function listDocuments() {
  return request<
    {
      id: number
      filename: string
      is_public: boolean
      category: string
      summary: string
      vector_status: 'none' | 'processing' | 'ready' | 'failed'
      created_at: string
      updated_at: string
    }[]
  >('/documents/files')
}

export function documentFile(id: number) {
  return fileBlob(`/documents/files/${id}`)
}

export function updateDocument(id: number, category: string, isPublic: boolean, summary: string) {
  return request<{ id: number; filename: string; is_public: boolean; category: string }>(`/documents/files/${id}`, {
    method: 'PATCH',
    key: 'edit',
    body: JSON.stringify({ category, is_public: isPublic, summary }),
  })
}

export function deleteDocument(id: number) {
  return request<void>(`/documents/files/${id}`, {
    method: 'DELETE',
    key: 'delete',
  })
}

export function uploadDocument(
  file: File,
  category: string,
  isPublic: boolean,
  summary: string,
  vectorize: boolean,
  onProgress: (loaded: number, total: number) => void,
) {
  const body = new FormData()
  body.append('file', file)
  body.append('category', category)
  body.append('is_public', isPublic ? 'true' : 'false')
  body.append('summary', summary)
  body.append('vectorize', vectorize ? 'true' : 'false')
  return upload<{
    id: number
    filename: string
    is_public: boolean
    category: string
    vector_status: 'none' | 'processing' | 'ready' | 'failed'
  }>('/documents/upload', body, onProgress, 'upload')
}

export type ChatTurn = { q: string; answer: string; sources: { filename: string; text: string }[] }
export type ChatSession = { id: number; title: string; turns: ChatTurn[]; updated_at: string }

export function listChats() {
  return request<ChatSession[]>('/chat/sessions')
}

export function createChat() {
  return request<ChatSession>('/chat/sessions', { method: 'POST', silent: true })
}

export function deleteChat(id: number) {
  return request<void>(`/chat/sessions/${id}`, { method: 'DELETE', silent: true })
}

export async function askLibrary(
  query: string,
  chatId: number,
  onEvent: (event: { type: string; text?: string; sources?: ChatTurn['sources']; chat?: ChatSession; detail?: string }) => void,
) {
  const base = import.meta.env.VITE_API_BASE_URL ?? '/api'
  const res = await fetch(`${base}/chat`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, chat_id: chatId }),
  })
  if (!res.ok || !res.body) throw new Error('CHAT_UNAVAILABLE')
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buf = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buf += decoder.decode(value, { stream: true })
    const chunks = buf.split('\n\n')
    buf = chunks.pop() ?? ''
    for (const chunk of chunks) {
      const line = chunk.split('\n').find((item) => item.startsWith('data: '))
      if (!line) continue
      onEvent(JSON.parse(line.slice(6)) as { type: string; text?: string; sources?: ChatTurn['sources']; chat?: ChatSession; detail?: string })
    }
  }
}

export function vectorizeDocument(id: number) {
  return request<{
    id: number
    filename: string
    is_public: boolean
    category: string
    summary: string
    vector_status: 'none' | 'processing' | 'ready' | 'failed'
  }>(`/documents/files/${id}/vectorize`, {
    method: 'POST',
    key: 'vectorize',
  })
}
