import { useState, useCallback, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { getMessages, getRoomById } from '../db/api'
import type { Message, Room } from '../db/types'

export default function History() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const roomId = searchParams.get('roomId')
  
  const [room, setRoom] = useState<Room | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [loading, setLoading] = useState(true)
  const [hasMore, setHasMore] = useState(true)
  const [offset, setOffset] = useState(0)
  const limit = 50

  const loadRoom = useCallback(async () => {
    if (!roomId) return
    
    try {
      const data = await getRoomById(roomId)
      setRoom(data)
    } catch (error) {
      console.error('加载聊天室失败:', error)
    }
  }, [roomId])

  const loadMessages = useCallback(async (isLoadMore = false) => {
    if (!roomId) return
    
    try {
      const currentOffset = isLoadMore ? offset : 0
      const data = await getMessages(roomId, limit, currentOffset)
      
      if (isLoadMore) {
        setMessages(prev => [...prev, ...data])
      } else {
        setMessages(data)
      }
      
      setHasMore(data.length === limit)
      if (isLoadMore) {
        setOffset(prev => prev + limit)
      } else {
        setOffset(limit)
      }
    } catch (error) {
      console.error('加载历史记录失败:', error)
      alert('加载失败，请稍后重试')
    } finally {
      setLoading(false)
    }
  }, [roomId, offset])

  useEffect(() => {
    if (!roomId) {
      navigate('/rooms')
      return
    }
    
    const init = async () => {
      await loadRoom()
      await loadMessages()
    }
    
    init()
  }, [roomId, navigate, loadRoom, loadMessages])

  const handleLoadMore = () => {
    loadMessages(true)
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-xl text-muted-foreground">加载中...</div>
      </div>
    )
  }

  if (!room) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-xl text-muted-foreground">聊天室不存在</div>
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
          <h2 className="text-2xl font-bold text-primary-foreground">历史记录</h2>
          <p className="text-base text-primary-foreground opacity-90">{room.name}</p>
        </div>
      </div>

      <div className="px-6 py-4">
        {messages.length === 0 ? (
          <div className="text-center py-12">
            <div className="i-mdi-history text-6xl text-muted-foreground mb-4" />
            <p className="text-xl text-muted-foreground">暂无历史记录</p>
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((message) => {
              const displayName = message.is_anonymous ? 'momo' : message.sender_name
              const time = new Date(message.created_at).toLocaleString('zh-CN')

              if (message.message_type === 'system') {
                return (
                  <div key={message.id} className="flex justify-center py-2">
                    <div className="px-4 py-2 bg-muted/50 rounded-full text-base text-muted-foreground">
                      {message.content}
                    </div>
                  </div>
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

                  {message.is_recalled ? (
                    <div className="text-base text-muted-foreground italic">该消息已被撤回</div>
                  ) : message.message_type === 'voice' ? (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-base text-foreground">
                        <div className="i-mdi-microphone text-xl" />
                        <span>语音消息</span>
                      </div>
                      {message.voice_text && (
                        <div className="text-base text-muted-foreground pl-7">
                          转文字：{message.voice_text}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-base text-foreground whitespace-pre-wrap">{message.content}</div>
                  )}
                </div>
              )
            })}

            {hasMore && (
              <div className="flex justify-center py-4">
                <button
                  type="button"
                  onClick={handleLoadMore}
                  className="px-6 py-3 bg-primary text-primary-foreground rounded-lg text-base"
                >
                  加载更多
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
