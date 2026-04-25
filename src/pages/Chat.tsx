import { useState, useCallback, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContextWeb'
import { getRoomById, joinRoom, getMessages, sendMessage, recallMessage, getRoomMembers, deleteVoiceMessage, startScreenShare, stopScreenShare, getActiveScreenShare } from '../db/api'
import { supabase } from '../client/supabase'
import type { Room, Message, RoomMember, ScreenShare } from '../db/types'
import VoiceRecorder from '../components/VoiceRecorder'
import VoicePlayer from '../components/VoicePlayer'
import ScreenShareComponent from '../components/ScreenShare'
import { uploadVoiceMessage, deleteVoiceMessage as deleteVoiceFile } from '../utils/voice'
import { applyVoiceChange } from '../utils/voiceChange'

export default function Chat() {
  const { roomId } = useParams<{ roomId: string }>()
  const navigate = useNavigate()
  const { user } = useAuth()
  
  const [room, setRoom] = useState<Room | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [members, setMembers] = useState<RoomMember[]>([])
  const [loading, setLoading] = useState(true)
  const [content, setContent] = useState('')
  const [isAnonymous, setIsAnonymous] = useState(false)
  const [showMembers, setShowMembers] = useState(false)
  const [activeScreenShare, setActiveScreenShare] = useState<ScreenShare | null>(null)
  const [isSharing, setIsSharing] = useState(false)
  const [currentShareId, setCurrentShareId] = useState<string | null>(null)

  const loadRoom = useCallback(async () => {
    if (!roomId) return

    try {
      const roomData = await getRoomById(roomId)
      if (!roomData) {
        alert('聊天室不存在')
        navigate('/rooms')
        return
      }
      setRoom(roomData)
    } catch (error) {
      console.error('加载聊天室失败:', error)
    }
  }, [roomId, navigate])

  const loadMessages = useCallback(async () => {
    if (!roomId) return

    try {
      const data = await getMessages(roomId, 100)
      setMessages(data)
    } catch (error) {
      console.error('加载消息失败:', error)
    }
  }, [roomId])

  const loadMembers = useCallback(async () => {
    if (!roomId) return

    try {
      const data = await getRoomMembers(roomId)
      setMembers(data)
    } catch (error) {
      console.error('加载成员失败:', error)
    }
  }, [roomId])

  const loadScreenShare = useCallback(async () => {
    if (!roomId) return

    try {
      const data = await getActiveScreenShare(roomId)
      setActiveScreenShare(data)
      
      // 检查是否是当前用户在共享
      if (data && user && data.user_id === user.id) {
        setIsSharing(true)
        setCurrentShareId(data.id)
      }
    } catch (error) {
      console.error('加载屏幕共享状态失败:', error)
    }
  }, [roomId, user])

  const handleJoinRoom = useCallback(async () => {
    if (!roomId || !user) return

    const isGuest = localStorage.getItem('isGuest') === 'true'
    const guestNickname = localStorage.getItem('guestNickname') || ''
    const displayName = isGuest ? guestNickname : user.email?.split('@')[0] || '用户'

    try {
      await joinRoom(roomId, user.id, displayName, isGuest)
      await loadMembers()
    } catch (error) {
      console.error('加入聊天室失败:', error)
    }
  }, [roomId, user, loadMembers])

  useEffect(() => {
    const init = async () => {
      setLoading(true)
      await loadRoom()
      await loadMessages()
      await loadMembers()
      await loadScreenShare()
      await handleJoinRoom()
      setLoading(false)
    }

    init()
  }, [loadRoom, loadMessages, loadMembers, loadScreenShare, handleJoinRoom])

  useEffect(() => {
    if (!roomId) return

    const channel = supabase
      .channel(`room-${roomId}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
        filter: `room_id=eq.${roomId}`
      }, (payload) => {
        setMessages(prev => [...prev, payload.new as Message])
      })
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'messages',
        filter: `room_id=eq.${roomId}`
      }, (payload) => {
        setMessages(prev => prev.map(msg => 
          msg.id === payload.new.id ? payload.new as Message : msg
        ))
      })
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'screen_shares',
        filter: `room_id=eq.${roomId}`
      }, (payload) => {
        if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
          const share = payload.new as ScreenShare
          if (share.is_active) {
            setActiveScreenShare(share)
          } else {
            setActiveScreenShare(null)
          }
        }
      })
      .subscribe()

    return () => {
      channel.unsubscribe()
    }
  }, [roomId])

  const handleSend = async () => {
    if (!content.trim() || !roomId || !user) return

    const isGuest = localStorage.getItem('isGuest') === 'true'
    const guestNickname = localStorage.getItem('guestNickname') || ''
    const senderName = isAnonymous ? 'momo' : (isGuest ? guestNickname : user.email?.split('@')[0] || '用户')

    try {
      await sendMessage({
        roomId,
        senderId: user.id,
        senderName,
        isAnonymous,
        messageType: 'text',
        content: content.trim()
      })
      
      setContent('')
    } catch (error) {
      console.error('发送消息失败:', error)
      alert('发送失败')
    }
  }

  const handleRecall = async (messageId: string) => {
    if (window.confirm('确定要撤回这条消息吗？')) {
      try {
        await recallMessage(messageId)
      } catch (error) {
        console.error('撤回失败:', error)
        alert('撤回失败')
      }
    }
  }

  const handleVoiceRecord = async (blob: Blob, duration: number, transcript?: string) => {
    if (!roomId || !user) return

    const isGuest = localStorage.getItem('isGuest') === 'true'
    const guestNickname = localStorage.getItem('guestNickname') || ''
    const senderName = isAnonymous ? 'momo' : (isGuest ? guestNickname : user.email?.split('@')[0] || '用户')

    try {
      // 如果是匿名身份，应用变声
      let finalBlob = blob
      if (isAnonymous) {
        finalBlob = await applyVoiceChange(blob, -3) // 降低3个半音
      }

      // 上传语音文件
      const uploadResult = await uploadVoiceMessage(finalBlob, user.id)
      
      if (!uploadResult.success || !uploadResult.url) {
        alert(uploadResult.error || '上传失败')
        return
      }

      // 使用转文字结果，如果没有则使用默认文本
      const voiceText = transcript || `[语音消息 ${duration}秒]`

      // 发送语音消息
      await sendMessage({
        roomId,
        senderId: user.id,
        senderName,
        isAnonymous,
        messageType: 'voice',
        voiceUrl: uploadResult.url,
        voiceText,
        isVoiceChanged: isAnonymous // 匿名时标记为变声
      })
    } catch (error) {
      console.error('发送语音消息失败:', error)
      alert('发送失败')
    }
  }

  const handleDeleteVoice = async (messageId: string, voiceUrl: string) => {
    try {
      // 删除Storage中的文件
      await deleteVoiceFile(voiceUrl)
      
      // 更新数据库记录
      await deleteVoiceMessage(messageId)
    } catch (error) {
      console.error('删除语音消息失败:', error)
      alert('删除失败')
    }
  }

  const handleStartScreenShare = async () => {
    if (!roomId || !user) return

    const isGuest = localStorage.getItem('isGuest') === 'true'
    const guestNickname = localStorage.getItem('guestNickname') || ''
    const userName = isGuest ? guestNickname : user.email?.split('@')[0] || '用户'

    try {
      const share = await startScreenShare(roomId, user.id, userName)
      setIsSharing(true)
      setCurrentShareId(share.id)
      setActiveScreenShare(share)

      // 发送系统消息
      await sendMessage({
        roomId,
        senderId: user.id,
        senderName: userName,
        isAnonymous: false,
        messageType: 'system',
        content: `${userName} 开始共享屏幕`
      })
    } catch (error) {
      console.error('开始屏幕共享失败:', error)
      alert('开始屏幕共享失败')
    }
  }

  const handleStopScreenShare = async () => {
    if (!currentShareId || !roomId || !user) return

    const isGuest = localStorage.getItem('isGuest') === 'true'
    const guestNickname = localStorage.getItem('guestNickname') || ''
    const userName = isGuest ? guestNickname : user.email?.split('@')[0] || '用户'

    try {
      await stopScreenShare(currentShareId)
      setIsSharing(false)
      setCurrentShareId(null)
      setActiveScreenShare(null)

      // 发送系统消息
      await sendMessage({
        roomId,
        senderId: user.id,
        senderName: userName,
        isAnonymous: false,
        messageType: 'system',
        content: `${userName} 停止了屏幕共享`
      })
    } catch (error) {
      console.error('停止屏幕共享失败:', error)
      alert('停止屏幕共享失败')
    }
  }

  const handleExportChat = () => {
    if (messages.length === 0) {
      alert('当前无聊天记录可导出')
      return
    }

    try {
      // 生成txt内容
      let txtContent = `聊天室：${room?.name || '未知'}\n`
      txtContent += `导出时间：${new Date().toLocaleString('zh-CN')}\n`
      txtContent += `消息总数：${messages.length}\n`
      txtContent += `${'='.repeat(50)}\n\n`

      messages.forEach((msg) => {
        const time = new Date(msg.created_at).toLocaleString('zh-CN')
        const sender = msg.is_anonymous ? 'momo' : msg.sender_name
        const ip = msg.ip_address || '未知IP'
        
        let content = ''
        if (msg.message_type === 'system') {
          content = `[系统消息] ${msg.content}`
        } else if (msg.is_recalled) {
          content = '[该消息已被撤回]'
        } else if (msg.message_type === 'voice') {
          if (msg.voice_url) {
            content = `[语音消息] ${msg.voice_text || '无转文字内容'}`
            if (!msg.voice_url.startsWith('http')) {
              content += ' [已删除]'
            }
          } else {
            content = '[语音消息已删除]'
          }
        } else {
          content = msg.content || ''
        }

        txtContent += `[${time}] ${sender} (${ip})\n${content}\n\n`
      })

      // 创建Blob并下载
      const blob = new Blob([txtContent], { type: 'text/plain;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `聊天记录_${room?.name || 'chat'}_${new Date().getTime()}.txt`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch (error) {
      console.error('导出聊天记录失败:', error)
      alert('导出失败，请重试')
    }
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
    <div className="h-screen flex flex-col bg-background">
      <div className="bg-primary px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => navigate('/rooms')}
            className="w-10 h-10 bg-primary-foreground/20 rounded-lg flex items-center justify-center"
          >
            <div className="i-mdi-arrow-left text-2xl text-primary-foreground" />
          </button>
          <div>
            <h2 className="text-2xl font-bold text-primary-foreground">{room.name}</h2>
            <p className="text-base text-primary-foreground opacity-90">
              {members.length} 人在线
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate(`/search?roomId=${roomId}`)}
            className="w-10 h-10 bg-primary-foreground/20 rounded-lg flex items-center justify-center"
            title="搜索消息"
          >
            <div className="i-mdi-magnify text-2xl text-primary-foreground" />
          </button>
          <button
            type="button"
            onClick={() => navigate(`/history?roomId=${roomId}`)}
            className="w-10 h-10 bg-primary-foreground/20 rounded-lg flex items-center justify-center"
            title="历史记录"
          >
            <div className="i-mdi-history text-2xl text-primary-foreground" />
          </button>
          <button
            type="button"
            onClick={handleExportChat}
            className="w-10 h-10 bg-primary-foreground/20 rounded-lg flex items-center justify-center"
            title="导出聊天记录"
          >
            <div className="i-mdi-download text-2xl text-primary-foreground" />
          </button>
          <button
            type="button"
            onClick={() => setShowMembers(true)}
            className="w-10 h-10 bg-primary-foreground/20 rounded-lg flex items-center justify-center"
            title="成员列表"
          >
            <div className="i-mdi-account-multiple text-2xl text-primary-foreground" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-4">
        {messages.map((message) => {
          const isOwn = message.sender_id === user?.id
          const displayName = message.is_anonymous ? 'momo' : message.sender_name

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
            <div key={message.id} className={`flex gap-3 py-3 ${isOwn ? 'flex-row-reverse' : 'flex-row'}`}>
              <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center flex-shrink-0">
                <div className={`i-mdi-${message.is_anonymous ? 'incognito' : 'account'} text-2xl text-primary`} />
              </div>

              <div className={`flex-1 ${isOwn ? 'items-end' : 'items-start'} flex flex-col`}>
                <div className="text-base text-muted-foreground mb-1">{displayName}</div>

                {message.is_recalled ? (
                  <div className="px-4 py-2 bg-muted/30 rounded-lg text-base text-muted-foreground italic">
                    {message.content || '该消息已被撤回'}
                  </div>
                ) : message.message_type === 'voice' && message.voice_url ? (
                  <div className="space-y-2">
                    <VoicePlayer
                      url={message.voice_url}
                      duration={parseInt(message.voice_text?.match(/\d+/)?.[0] || '0')}
                      canDelete={isOwn}
                      onDelete={() => handleDeleteVoice(message.id, message.voice_url!)}
                    />
                    {message.voice_text && (
                      <div className="text-sm text-muted-foreground italic">
                        {message.voice_text}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className={`px-4 py-3 rounded-xl max-w-md ${
                    isOwn
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-card border border-border text-foreground'
                  }`}>
                    <p className="text-xl break-words">{message.content}</p>
                  </div>
                )}

                <div className="flex items-center gap-2 mt-1">
                  <span className="text-xs text-muted-foreground">
                    {new Date(message.created_at).toLocaleTimeString()}
                  </span>
                  {isOwn && !message.is_recalled && message.message_type !== 'voice' && (
                    <button
                      type="button"
                      onClick={() => handleRecall(message.id)}
                      className="text-xs text-destructive"
                    >
                      撤回
                    </button>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* 屏幕共享区域 */}
      <div className="px-6 py-4 bg-card border-t-2 border-border">
        <ScreenShareComponent
          roomId={roomId || ''}
          userId={user?.id || ''}
          userName={
            localStorage.getItem('isGuest') === 'true'
              ? localStorage.getItem('guestNickname') || '访客'
              : user?.email?.split('@')[0] || '用户'
          }
          onStartShare={handleStartScreenShare}
          onStopShare={handleStopScreenShare}
          isSharing={isSharing}
          activeSharerName={activeScreenShare?.user_name || null}
          remoteStream={null}
        />
      </div>

      <div className="bg-card border-t-2 border-border px-6 py-4">
        <div className="flex items-center gap-2 mb-3">
          <span className="text-base text-foreground">身份:</span>
          <button
            type="button"
            onClick={() => setIsAnonymous(!isAnonymous)}
            className={`px-4 py-2 rounded-lg text-base font-medium transition-all ${
              isAnonymous
                ? 'bg-primary text-primary-foreground'
                : 'bg-secondary text-secondary-foreground'
            }`}
          >
            {isAnonymous ? 'momo (匿名)' : '实名'}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <input
            className="flex-1 text-xl text-foreground bg-background border-2 border-input rounded-lg px-4 py-3 outline-none focus:border-primary transition-colors"
            placeholder="输入消息..."
            value={content}
            onChange={(e) => setContent(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && handleSend()}
          />

          <VoiceRecorder
            onRecordComplete={handleVoiceRecord}
            disabled={false}
          />

          <button
            type="button"
            onClick={handleSend}
            className="w-12 h-12 bg-primary text-primary-foreground rounded-lg flex items-center justify-center"
          >
            <div className="i-mdi-send text-2xl" />
          </button>
        </div>
      </div>

      {showMembers && (
        <div className="fixed inset-0 bg-foreground/50 flex items-center justify-center z-50 px-6">
          <div className="bg-card rounded-2xl w-full max-w-md max-h-96 overflow-y-auto">
            <div className="sticky top-0 bg-card px-6 py-4 border-b border-border flex items-center justify-between">
              <h3 className="text-2xl font-bold text-foreground">成员列表</h3>
              <button
                type="button"
                onClick={() => setShowMembers(false)}
                className="w-8 h-8 flex items-center justify-center"
              >
                <div className="i-mdi-close text-2xl text-foreground" />
              </button>
            </div>
            <div className="px-6 py-4 space-y-3">
              {members.map((member) => (
                <div key={member.id} className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center">
                    <div className="i-mdi-account text-2xl text-primary" />
                  </div>
                  <div className="flex-1">
                    <div className="text-xl text-foreground">{member.display_name}</div>
                    <div className="text-base text-muted-foreground">
                      {member.is_guest ? '访客' : '用户'}
                    </div>
                  </div>
                  {room.host_id === member.user_id && (
                    <div className="px-3 py-1 bg-primary/10 text-primary rounded-full text-base">
                      主持人
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
