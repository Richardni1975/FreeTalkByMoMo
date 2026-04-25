import { useState, useCallback } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { searchMessages, getRoomById } from '../db/api'
import type { Message, Room } from '../db/types'

export default function Search() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const roomId = searchParams.get('roomId')
  
  const [keyword, setKeyword] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [room, setRoom] = useState<Room | null>(null)
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false)

  const loadRoom = useCallback(async () => {
    if (!roomId) return
    
    try {
      const data = await getRoomById(roomId)
      setRoom(data)
    } catch (error) {
      console.error('加载聊天室失败:', error)
    }
  }, [roomId])

  const handleSearch = async () => {
    if (!keyword.trim()) {
      alert('请输入搜索关键词')
      return
    }

    if (!roomId) {
      alert('聊天室ID不存在')
      return
    }

    setLoading(true)
    setSearched(true)

    try {
      const data = await searchMessages(roomId, keyword.trim())
      setMessages(data)
      
      if (!room) {
        await loadRoom()
      }
    } catch (error) {
      console.error('搜索失败:', error)
      alert('搜索失败，请重试')
    } finally {
      setLoading(false)
    }
  }

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSearch()
    }
  }

  if (!roomId) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="i-mdi-alert-circle text-6xl text-destructive mb-4" />
          <p className="text-xl text-muted-foreground">请从聊天室进入搜索</p>
          <button
            type="button"
            onClick={() => navigate('/rooms')}
            className="mt-4 px-6 py-3 bg-primary text-primary-foreground rounded-lg text-base"
          >
            返回聊天室列表
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="bg-primary px-6 py-4 flex items-center gap-4">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="w-10 h-10 bg-primary-foreground/20 rounded-lg flex items-center justify-center"
        >
          <div className="i-mdi-arrow-left text-2xl text-primary-foreground" />
        </button>
        <div>
          <h2 className="text-2xl font-bold text-primary-foreground">消息搜索</h2>
          {room && <p className="text-base text-primary-foreground opacity-90">{room.name}</p>}
        </div>
      </div>

      <div className="px-6 py-4">
        <div className="flex gap-2 mb-6">
          <input
            type="text"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="输入关键词搜索消息..."
            className="flex-1 px-4 py-3 bg-background border-2 border-border rounded-lg text-xl text-foreground outline-none focus:border-primary"
          />
          <button
            type="button"
            onClick={handleSearch}
            disabled={loading}
            className="px-6 py-3 bg-primary text-primary-foreground rounded-lg text-xl flex items-center gap-2 disabled:opacity-50"
          >
            <div className="i-mdi-magnify text-2xl" />
            <span>{loading ? '搜索中...' : '搜索'}</span>
          </button>
        </div>

        {!searched ? (
          <div className="text-center py-12">
            <div className="i-mdi-magnify text-6xl text-muted-foreground mb-4" />
            <p className="text-xl text-muted-foreground">输入关键词开始搜索</p>
            <p className="text-base text-muted-foreground mt-2">支持搜索文字消息和语音转文字内容</p>
          </div>
        ) : messages.length === 0 ? (
          <div className="text-center py-12">
            <div className="i-mdi-file-search-outline text-6xl text-muted-foreground mb-4" />
            <p className="text-xl text-muted-foreground">未找到相关消息</p>
            <p className="text-base text-muted-foreground mt-2">试试其他关键词</p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="text-base text-muted-foreground mb-4">
              找到 {messages.length} 条相关消息
            </div>

            {messages.map((message) => {
              const displayName = message.is_anonymous ? 'momo' : message.sender_name
              const time = new Date(message.created_at).toLocaleString('zh-CN')

              // 高亮关键词
              const highlightText = (text: string) => {
                if (!keyword) return text
                const parts = text.split(new RegExp(`(${keyword})`, 'gi'))
                return parts.map((part, index) =>
                  part.toLowerCase() === keyword.toLowerCase() ? (
                    <span key={index} className="bg-yellow-200 text-foreground font-bold">
                      {part}
                    </span>
                  ) : (
                    part
                  )
                )
              }

              return (
                <div key={message.id} className="bg-card rounded-lg p-4 border-2 border-border">
                  <div className="flex items-center gap-3 mb-2">
                    <div className="w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center">
                      <div className={`i-mdi-${message.is_anonymous ? 'incognito' : 'account'} text-xl text-primary`} />
                    </div>
                    <div className="flex-1">
                      <div className="text-base font-medium text-foreground">{displayName}</div>
                      <div className="text-sm text-muted-foreground">{time}</div>
                    </div>
                  </div>

                  {message.message_type === 'voice' ? (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-base text-foreground">
                        <div className="i-mdi-microphone text-xl" />
                        <span>语音消息</span>
                      </div>
                      {message.voice_text && (
                        <div className="text-base text-foreground pl-7">
                          转文字：{highlightText(message.voice_text)}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-base text-foreground whitespace-pre-wrap">
                      {message.content && highlightText(message.content)}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
