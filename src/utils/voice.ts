import { supabase } from '@/client/supabase'

export interface VoiceRecordingResult {
  blob: Blob
  duration: number
  url: string
}

export interface VoiceUploadResult {
  success: boolean
  url?: string
  error?: string
}

/**
 * 检查浏览器是否支持录音
 */
export function isRecordingSupported(): boolean {
  if (typeof window === 'undefined') return false
  if (!navigator.mediaDevices) return false
  
  return !!(
    typeof navigator.mediaDevices.getUserMedia === 'function' && 
    'MediaRecorder' in window
  )
}

/**
 * 请求麦克风权限
 */
export async function requestMicrophonePermission(): Promise<boolean> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    // 立即停止所有轨道
    stream.getTracks().forEach(track => {
      track.stop()
    })
    return true
  } catch (error) {
    console.error('麦克风权限请求失败:', error)
    return false
  }
}

/**
 * 录音类
 */
export class VoiceRecorder {
  private mediaRecorder: MediaRecorder | null = null
  private audioChunks: Blob[] = []
  private stream: MediaStream | null = null
  private startTime: number = 0

  /**
   * 开始录音
   */
  async start(): Promise<void> {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      
      // 尝试使用最佳音频格式
      const mimeType = this.getSupportedMimeType()
      
      this.mediaRecorder = new MediaRecorder(this.stream, {
        mimeType,
        audioBitsPerSecond: 128000
      })

      this.audioChunks = []
      this.startTime = Date.now()

      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          this.audioChunks.push(event.data)
        }
      }

      this.mediaRecorder.start()
    } catch (error) {
      console.error('开始录音失败:', error)
      throw new Error('无法开始录音，请检查麦克风权限')
    }
  }

  /**
   * 停止录音
   */
  async stop(): Promise<VoiceRecordingResult> {
    return new Promise((resolve, reject) => {
      if (!this.mediaRecorder) {
        reject(new Error('录音器未初始化'))
        return
      }

      this.mediaRecorder.onstop = () => {
        const duration = Math.floor((Date.now() - this.startTime) / 1000)
        const mimeType = this.mediaRecorder?.mimeType || 'audio/webm'
        const blob = new Blob(this.audioChunks, { type: mimeType })
        const url = URL.createObjectURL(blob)

        // 停止所有音频轨道
        this.stream?.getTracks().forEach(track => {
          track.stop()
        })

        resolve({ blob, duration, url })
      }

      this.mediaRecorder.stop()
    })
  }

  /**
   * 取消录音
   */
  cancel(): void {
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop()
    }
    this.stream?.getTracks().forEach(track => {
      track.stop()
    })
    this.audioChunks = []
  }

  /**
   * 获取支持的MIME类型
   */
  private getSupportedMimeType(): string {
    const types = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/ogg;codecs=opus',
      'audio/mp4',
      'audio/mpeg'
    ]

    for (const type of types) {
      if (MediaRecorder.isTypeSupported(type)) {
        return type
      }
    }

    return 'audio/webm' // 默认
  }
}

/**
 * 上传语音文件到Supabase Storage
 */
export async function uploadVoiceMessage(
  blob: Blob,
  userId: string
): Promise<VoiceUploadResult> {
  try {
    // 生成唯一文件名
    const timestamp = Date.now()
    const random = Math.random().toString(36).substring(7)
    const extension = getFileExtension(blob.type)
    const fileName = `${userId}/${timestamp}-${random}.${extension}`

    // 上传到Supabase Storage
    const { data, error } = await supabase.storage
      .from('voice-messages')
      .upload(fileName, blob, {
        contentType: blob.type,
        cacheControl: '3600',
        upsert: false
      })

    if (error) {
      console.error('上传语音文件失败:', error)
      return { success: false, error: error.message }
    }

    // 获取公开URL
    const { data: urlData } = supabase.storage
      .from('voice-messages')
      .getPublicUrl(data.path)

    return {
      success: true,
      url: urlData.publicUrl
    }
  } catch (error) {
    console.error('上传语音文件异常:', error)
    return {
      success: false,
      error: error instanceof Error ? error.message : '上传失败'
    }
  }
}

/**
 * 删除语音文件
 */
export async function deleteVoiceMessage(url: string): Promise<boolean> {
  try {
    // 从URL中提取文件路径
    const urlObj = new URL(url)
    const pathParts = urlObj.pathname.split('/voice-messages/')
    if (pathParts.length < 2) {
      console.error('无效的语音文件URL')
      return false
    }

    const filePath = pathParts[1]

    const { error } = await supabase.storage
      .from('voice-messages')
      .remove([filePath])

    if (error) {
      console.error('删除语音文件失败:', error)
      return false
    }

    return true
  } catch (error) {
    console.error('删除语音文件异常:', error)
    return false
  }
}

/**
 * 根据MIME类型获取文件扩展名
 */
function getFileExtension(mimeType: string): string {
  const map: Record<string, string> = {
    'audio/webm': 'webm',
    'audio/ogg': 'ogg',
    'audio/mp4': 'mp4',
    'audio/mpeg': 'mp3',
    'audio/wav': 'wav'
  }

  // 移除codecs部分
  const baseType = mimeType.split(';')[0]
  return map[baseType] || 'webm'
}

/**
 * 格式化时长（秒 -> MM:SS）
 */
export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
}
