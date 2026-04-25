import { useState, useRef, useEffect, useCallback } from 'react'
import { 
  isScreenShareSupported, 
  getScreenShareStream, 
  stopScreenShareStream,
  onScreenShareEnded,
  offScreenShareEnded
} from '@/utils/screenShare'

interface ScreenShareProps {
  roomId: string
  userId: string
  userName: string
  onStartShare: () => Promise<void>
  onStopShare: () => Promise<void>
  isSharing: boolean
  activeSharerName: string | null
  remoteStream: MediaStream | null
}

export default function ScreenShare({
  roomId,
  userId,
  userName,
  onStartShare,
  onStopShare,
  isSharing,
  activeSharerName,
  remoteStream
}: ScreenShareProps) {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null)
  const [isSupported, setIsSupported] = useState(true)
  const [isFullscreen, setIsFullscreen] = useState(false)
  
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    setIsSupported(isScreenShareSupported())
  }, [])

  // 处理本地流或远程流的显示
  useEffect(() => {
    const stream = localStream || remoteStream
    
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream
    }
  }, [localStream, remoteStream])

  const handleStopShare = useCallback(async () => {
    if (localStream) {
      stopScreenShareStream(localStream)
      setLocalStream(null)
    }

    // 调用父组件的回调
    await onStopShare()
  }, [localStream, onStopShare])

  // 监听屏幕共享停止事件（用户通过浏览器UI停止）
  useEffect(() => {
    if (!localStream) return

    const videoTrack = localStream.getVideoTracks()[0]
    if (!videoTrack) return

    const handleEnded = () => {
      handleStopShare()
    }

    onScreenShareEnded(videoTrack, handleEnded)

    return () => {
      offScreenShareEnded(videoTrack, handleEnded)
    }
  }, [localStream, handleStopShare])

  const handleStartShare = async () => {
    if (!isSupported) {
      alert('您的浏览器不支持屏幕共享功能，请使用Chrome、Firefox或Edge浏览器')
      return
    }

    try {
      const { stream } = await getScreenShareStream(true)
      setLocalStream(stream)
      
      // 调用父组件的回调
      await onStartShare()
    } catch (error) {
      console.error('开始屏幕共享失败:', error)
      
      if (error instanceof Error) {
        if (error.message.includes('取消')) {
          // 用户取消，不显示错误
          return
        }
        alert(error.message)
      } else {
        alert('开始屏幕共享失败')
      }
    }
  }

  const toggleFullscreen = () => {
    if (!containerRef.current) return

    if (!isFullscreen) {
      containerRef.current.requestFullscreen()
      setIsFullscreen(true)
    } else {
      document.exitFullscreen()
      setIsFullscreen(false)
    }
  }

  // 监听全屏状态变化
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement)
    }

    document.addEventListener('fullscreenchange', handleFullscreenChange)
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange)
    }
  }, [])

  if (!isSupported) {
    return (
      <div className="text-center py-4">
        <p className="text-base text-destructive">您的浏览器不支持屏幕共享功能</p>
        <p className="text-sm text-muted-foreground mt-2">请使用Chrome、Firefox或Edge浏览器</p>
      </div>
    )
  }

  const hasActiveShare = isSharing || activeSharerName
  const displayStream = localStream || remoteStream

  return (
    <div className="space-y-4">
      {/* 控制按钮 */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {!hasActiveShare ? (
            <button
              type="button"
              onClick={handleStartShare}
              className="px-6 py-3 bg-primary text-primary-foreground rounded-lg flex items-center gap-2 text-xl"
            >
              <div className="i-mdi-monitor-share text-2xl" />
              <span>开始共享屏幕</span>
            </button>
          ) : isSharing ? (
            <button
              type="button"
              onClick={handleStopShare}
              className="px-6 py-3 bg-destructive text-destructive-foreground rounded-lg flex items-center gap-2 text-xl"
            >
              <div className="i-mdi-monitor-off text-2xl" />
              <span>停止共享</span>
            </button>
          ) : (
            <div className="px-6 py-3 bg-muted rounded-lg flex items-center gap-2 text-xl text-muted-foreground">
              <div className="i-mdi-monitor text-2xl" />
              <span>{activeSharerName} 正在共享屏幕</span>
            </div>
          )}
        </div>

        {displayStream && (
          <button
            type="button"
            onClick={toggleFullscreen}
            className="w-12 h-12 bg-secondary text-secondary-foreground rounded-lg flex items-center justify-center"
            title={isFullscreen ? '退出全屏' : '全屏查看'}
          >
            <div className={`i-mdi-${isFullscreen ? 'fullscreen-exit' : 'fullscreen'} text-2xl`} />
          </button>
        )}
      </div>

      {/* 视频显示区域 */}
      {displayStream && (
        <div 
          ref={containerRef}
          className="relative bg-black rounded-xl overflow-hidden"
          style={{ aspectRatio: '16/9' }}
        >
          <video
            ref={videoRef}
            autoPlay
            playsInline
            className="w-full h-full object-contain"
          />
          
          {/* 共享者信息 */}
          <div className="absolute top-4 left-4 px-4 py-2 bg-black/70 text-white rounded-lg flex items-center gap-2">
            <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
            <span className="text-base">
              {isSharing ? '你正在共享' : `${activeSharerName} 正在共享`}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
