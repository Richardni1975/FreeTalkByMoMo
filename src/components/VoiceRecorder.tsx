import { useState, useRef, useEffect } from 'react'
import { VoiceRecorder as Recorder, isRecordingSupported, requestMicrophonePermission, formatDuration } from '@/utils/voice'
import { RealtimeSpeechRecognizer, isSpeechRecognitionSupported } from '@/utils/speechRecognition'

interface VoiceRecorderProps {
  onRecordComplete: (blob: Blob, duration: number, transcript?: string) => void
  onCancel?: () => void
  disabled?: boolean
}

export default function VoiceRecorder({ onRecordComplete, onCancel, disabled }: VoiceRecorderProps) {
  const [isRecording, setIsRecording] = useState(false)
  const [duration, setDuration] = useState(0)
  const [isSupported, setIsSupported] = useState(true)
  const [hasPermission, setHasPermission] = useState(false)

  const recorderRef = useRef<Recorder | null>(null)
  const recognizerRef = useRef<RealtimeSpeechRecognizer | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    // 检查浏览器支持
    setIsSupported(isRecordingSupported())

    // 初始化语音识别器（如果支持）
    if (isSpeechRecognitionSupported()) {
      try {
        recognizerRef.current = new RealtimeSpeechRecognizer('zh-CN')
      } catch (error) {
        console.error('初始化语音识别失败:', error)
      }
    }

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current)
      }
    }
  }, [])

  const startRecording = async () => {
    if (!isSupported) {
      alert('您的浏览器不支持录音功能，请使用Chrome、Firefox或Edge浏览器')
      return
    }

    if (disabled) return

    // 请求麦克风权限
    if (!hasPermission) {
      const granted = await requestMicrophonePermission()
      if (!granted) {
        alert('需要麦克风权限才能录音，请在浏览器设置中允许麦克风访问')
        return
      }
      setHasPermission(true)
    }

    try {
      recorderRef.current = new Recorder()
      await recorderRef.current.start()
      setIsRecording(true)
      setDuration(0)

      // 启动语音识别
      if (recognizerRef.current) {
        try {
          recognizerRef.current.start()
        } catch (error) {
          console.error('启动语音识别失败:', error)
        }
      }

      // 开始计时
      timerRef.current = setInterval(() => {
        setDuration(prev => prev + 1)
      }, 1000)
    } catch (error) {
      console.error('开始录音失败:', error)
      alert('开始录音失败，请检查麦克风权限')
    }
  }

  const stopRecording = async () => {
    if (!recorderRef.current || !isRecording) return

    try {
      const result = await recorderRef.current.stop()
      
      // 停止语音识别并获取结果
      let transcript = ''
      if (recognizerRef.current) {
        try {
          recognizerRef.current.stop()
          transcript = recognizerRef.current.getTranscript()
          recognizerRef.current.clear()
        } catch (error) {
          console.error('获取语音识别结果失败:', error)
        }
      }
      
      // 停止计时
      if (timerRef.current) {
        clearInterval(timerRef.current)
        timerRef.current = null
      }

      setIsRecording(false)

      // 检查录音时长
      if (result.duration < 1) {
        alert('录音时间过短，请重新录制')
        URL.revokeObjectURL(result.url)
        return
      }

      // 回调，传递转文字结果
      onRecordComplete(result.blob, result.duration, transcript)
      setDuration(0)
    } catch (error) {
      console.error('停止录音失败:', error)
      alert('停止录音失败')
      setIsRecording(false)
      setDuration(0)
    }
  }

  const cancelRecording = () => {
    if (recorderRef.current) {
      recorderRef.current.cancel()
    }

    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }

    setIsRecording(false)
    setDuration(0)

    if (onCancel) {
      onCancel()
    }
  }

  if (!isSupported) {
    return (
      <div className="text-center py-4">
        <p className="text-base text-destructive">您的浏览器不支持录音功能</p>
        <p className="text-sm text-muted-foreground mt-2">请使用Chrome、Firefox或Edge浏览器</p>
      </div>
    )
  }

  return (
    <div className="flex items-center gap-2">
      {isRecording ? (
        <>
          <div className="flex items-center gap-2 flex-1">
            <div className="flex items-center gap-1">
              <div className="w-2 h-2 bg-destructive rounded-full animate-pulse" />
              <div className="w-2 h-2 bg-destructive rounded-full animate-pulse animation-delay-200" />
              <div className="w-2 h-2 bg-destructive rounded-full animate-pulse animation-delay-400" />
            </div>
            <span className="text-xl text-foreground font-mono">{formatDuration(duration)}</span>
          </div>

          <button
            type="button"
            onClick={cancelRecording}
            className="w-12 h-12 bg-secondary text-secondary-foreground rounded-lg flex items-center justify-center"
          >
            <div className="i-mdi-close text-2xl" />
          </button>

          <button
            type="button"
            onClick={stopRecording}
            className="w-12 h-12 bg-primary text-primary-foreground rounded-lg flex items-center justify-center"
          >
            <div className="i-mdi-check text-2xl" />
          </button>
        </>
      ) : (
        <button
          type="button"
          onMouseDown={startRecording}
          onMouseUp={stopRecording}
          onMouseLeave={() => {
            if (isRecording) {
              cancelRecording()
            }
          }}
          onTouchStart={startRecording}
          onTouchEnd={stopRecording}
          disabled={disabled}
          className="w-12 h-12 bg-primary text-primary-foreground rounded-lg flex items-center justify-center disabled:opacity-50 active:scale-95 transition-transform"
          title="长按录音，松开发送"
        >
          <div className="i-mdi-microphone text-2xl" />
        </button>
      )}
    </div>
  )
}
