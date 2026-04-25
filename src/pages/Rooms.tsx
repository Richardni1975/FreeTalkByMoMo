import { useState, useCallback, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContextWeb'
import { getActiveRooms, createRoom } from '../db/api'
import type { Room } from '../db/types'

export default function Rooms() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [rooms, setRooms] = useState<Room[]>([])
  const [loading, setLoading] = useState(false)
  const [showCreateDialog, setShowCreateDialog] = useState(false)
  const [roomName, setRoomName] = useState('')

  const loadRooms = useCallback(async () => {
    setLoading(true)
    try {
      const data = await getActiveRooms(50)
      setRooms(data)
    } catch (error) {
      console.error('加载聊天室失败:', error)
      alert('加载失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadRooms()
  }, [loadRooms])

  const handleCreateRoom = async () => {
    if (!roomName.trim()) {
      alert('请输入聊天室名称')
      return
    }

    if (!user) {
      alert('请先登录')
      navigate('/login')
      return
    }

    try {
      const room = await createRoom(roomName, user.id)
      alert('创建成功')
      setShowCreateDialog(false)
      setRoomName('')
      navigate(`/chat/${room.id}`)
    } catch (error) {
      console.error('创建聊天室失败:', error)
      alert('创建失败')
    }
  }

  const handleJoinRoom = (room: Room) => {
    if (room.member_count >= room.max_members) {
      alert('聊天室已满')
      return
    }
    navigate(`/chat/${room.id}`)
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="px-6 py-6 bg-gradient-primary">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-primary-foreground mb-2">即时群聊</h1>
            <p className="text-xl text-primary-foreground opacity-90">发现活跃的聊天室</p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/profile')}
            className="w-12 h-12 bg-primary-foreground/20 rounded-lg flex items-center justify-center"
          >
            <div className="i-mdi-account text-3xl text-primary-foreground" />
          </button>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-6">
        <div className="flex gap-3 mb-6">
          <button
            type="button"
            onClick={() => setShowCreateDialog(true)}
            className="flex-1 py-3 bg-primary text-primary-foreground text-xl font-medium rounded-lg"
          >
            <div className="flex items-center justify-center gap-2">
              <div className="i-mdi-plus-circle text-2xl" />
              创建聊天室
            </div>
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="text-xl text-muted-foreground">加载中...</div>
          </div>
        ) : rooms.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12">
            <div className="i-mdi-chat-outline text-6xl text-muted-foreground mb-4" />
            <p className="text-xl text-muted-foreground">暂无活跃聊天室</p>
            <p className="text-base text-muted-foreground mt-2">创建一个开始聊天吧</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {rooms.map((room) => (
              <div
                key={room.id}
                onClick={() => handleJoinRoom(room)}
                className="bg-card rounded-xl p-4 shadow-card border border-border cursor-pointer hover:shadow-elegant transition-shadow"
              >
                <div className="flex items-start justify-between mb-2">
                  <h3 className="text-2xl font-bold text-foreground flex-1">{room.name}</h3>
                  <div className={`px-3 py-1 rounded-full text-base ${
                    room.member_count >= room.max_members
                      ? 'bg-destructive/10 text-destructive'
                      : 'bg-primary/10 text-primary'
                  }`}>
                    {room.member_count}/{room.max_members}
                  </div>
                </div>
                <div className="flex items-center gap-4 text-base text-muted-foreground">
                  <div className="flex items-center gap-1">
                    <div className="i-mdi-account-multiple text-xl" />
                    <span>{room.member_count} 人在线</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <div className="i-mdi-clock-outline text-xl" />
                    <span>{new Date(room.created_at).toLocaleDateString()}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {showCreateDialog && (
        <div className="fixed inset-0 bg-foreground/50 flex items-center justify-center z-50 px-6">
          <div className="bg-card rounded-2xl p-6 w-full max-w-md">
            <h2 className="text-2xl font-bold text-foreground mb-4">创建聊天室</h2>
            <div className="mb-6">
              <div className="block text-xl text-foreground mb-2">聊天室名称</div>
              <input
                className="w-full text-xl text-foreground bg-background border-2 border-input rounded-lg px-4 py-3 outline-none focus:border-primary transition-colors"
                placeholder="请输入聊天室名称"
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
              />
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setShowCreateDialog(false)
                  setRoomName('')
                }}
                className="flex-1 py-3 bg-secondary text-secondary-foreground text-xl font-medium rounded-lg"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleCreateRoom}
                className="flex-1 py-3 bg-primary text-primary-foreground text-xl font-medium rounded-lg"
              >
                创建
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
