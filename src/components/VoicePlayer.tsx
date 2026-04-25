import { useState, useRef, useEffect } from 'react'
import { formatDuration } from '@/utils/voice'

interface VoicePlayerProps {
  url: string
  duration: number
  onDelete?: () => void
  canDelete?: boolean
}

export default function VoicePlayer({ url, duration, onDelete, canDelete }: VoicePlayerProps) {
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState(false)

  const audioRef = useRef<HTMLAudioElement | null>(null)

  useEffect(() => {
    // 创建audio元素
    const audio = new Audio(url)
    audioRef.current = audio

    audio.addEventListener('loadstart', () => setIsLoading(true))
    audio.addEventListener('canplay', () => setIsLoading(false))
    audio.addEventListener('error', () => {
      setError(true)
      setIsLoading(false)
    })

    audio.addEventListener('timeupdate', () => {
      setCurrentTime(Math.floor(audio.currentTime))
    })

    audio.addEventListener('ended', () => {
      setIsPlaying(false)
      setCurrentTime(0)
    })

    return () => {
      audio.pause()
      audio.src = ''
      audioRef.current = null
    }
  }, [url])

  const togglePlay = async () => {
    if (!audioRef.current || error) return

    if (isPlaying) {
      audioRef.current.pause()
      setIsPlaying(false)
    } else {
      try {
        await audioRef.current.play()
        setIsPlaying(true)
      } catch (err) {
        console.error('播放失败:', err)
        setError(true)
        alert('播放失败，请重试')
      }
    }
  }

  const handleDelete = () => {
    if (window.confirm('确定要删除这条语音消息吗？')) {
      // 停止播放
      if (audioRef.current) {
        audioRef.current.pause()
        setIsPlaying(false)
      }
      
      if (onDelete) {
        onDelete()
      }
    }
  }

  if (error) {
    return (
      <div className="flex items-center gap-2 px-4 py-3 bg-destructive/10 rounded-xl">
        <div className="i-mdi-alert-circle text-2xl text-destructive" />
        <span className="text-base text-destructive">语音加载失败</span>
      </div>
    )
  }

  return (
    <div className="flex items-center gap-3 px-4 py-3 bg-card border border-border rounded-xl min-w-48">
      <button
        type="button"
        onClick={togglePlay}
        disabled={isLoading}
        className="w-10 h-10 bg-primary text-primary-foreground rounded-full flex items-center justify-center disabled:opacity-50 flex-shrink-0"
      >
        {isLoading ? (
          <div className="i-mdi-loading text-2xl animate-spin" />
        ) : isPlaying ? (
          <div className="i-mdi-pause text-2xl" />
        ) : (
          <div className="i-mdi-play text-2xl" />
        )}
      </button>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <div className="flex-1 h-1 bg-secondary rounded-full overflow-hidden">
            <div
              className="h-full bg-primary transition-all duration-300"
              style={{ width: `${duration > 0 ? (currentTime / duration) * 100 : 0}%` }}
            />
          </div>
        </div>

        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground font-mono">
            {formatDuration(currentTime)}
          </span>
          <span className="text-sm text-muted-foreground font-mono">
            {formatDuration(duration)}
          </span>
        </div>
      </div>

      {canDelete && onDelete && (
        <button
          type="button"
          onClick={handleDelete}
          className="w-8 h-8 text-destructive hover:bg-destructive/10 rounded-lg flex items-center justify-center flex-shrink-0"
          title="删除语音消息"
        >
          <div className="i-mdi-delete text-xl" />
        </button>
      )}
    </div>
  )
}
