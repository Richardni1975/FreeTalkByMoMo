/**
 * 语音转文字工具
 * 使用浏览器原生的Web Speech API
 */

/**
 * 检查浏览器是否支持语音识别
 */
export function isSpeechRecognitionSupported(): boolean {
  return !!(
    (window as any).SpeechRecognition ||
    (window as any).webkitSpeechRecognition
  )
}

/**
 * 从音频Blob中识别语音并转换为文字
 * @param audioBlob 音频Blob
 * @param lang 语言代码，默认'zh-CN'
 * @returns 识别的文字
 */
export async function transcribeAudio(
  audioBlob: Blob,
  lang = 'zh-CN'
): Promise<string> {
  // 注意：Web Speech API 不支持直接从Blob识别
  // 需要实时录音时使用，或者使用第三方API
  // 这里提供一个简化的实现，实际使用时需要在录音过程中实时识别
  
  return new Promise((resolve, reject) => {
    if (!isSpeechRecognitionSupported()) {
      reject(new Error('浏览器不支持语音识别'))
      return
    }

    // 由于Web Speech API的限制，这里返回一个占位文字
    // 实际应用中，应该在录音时实时识别
    resolve('[语音内容]')
  })
}

/**
 * 创建实时语音识别器
 * 在录音过程中实时识别语音
 */
export class RealtimeSpeechRecognizer {
  private recognition: any
  private transcript = ''
  private isRecognizing = false

  constructor(lang = 'zh-CN') {
    if (!isSpeechRecognitionSupported()) {
      throw new Error('浏览器不支持语音识别')
    }

    const SpeechRecognition =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition

    this.recognition = new SpeechRecognition()
    this.recognition.lang = lang
    this.recognition.continuous = true
    this.recognition.interimResults = true
    this.recognition.maxAlternatives = 1

    this.recognition.onresult = (event: any) => {
      let interimTranscript = ''
      let finalTranscript = ''

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript
        if (event.results[i].isFinal) {
          finalTranscript += transcript
        } else {
          interimTranscript += transcript
        }
      }

      if (finalTranscript) {
        this.transcript += finalTranscript
      }
    }

    this.recognition.onerror = (event: any) => {
      console.error('语音识别错误:', event.error)
    }
  }

  /**
   * 开始识别
   */
  start(): void {
    if (this.isRecognizing) return

    try {
      this.transcript = ''
      this.recognition.start()
      this.isRecognizing = true
    } catch (error) {
      console.error('启动语音识别失败:', error)
    }
  }

  /**
   * 停止识别
   */
  stop(): void {
    if (!this.isRecognizing) return

    try {
      this.recognition.stop()
      this.isRecognizing = false
    } catch (error) {
      console.error('停止语音识别失败:', error)
    }
  }

  /**
   * 获取识别结果
   */
  getTranscript(): string {
    return this.transcript.trim() || '[语音内容]'
  }

  /**
   * 清空识别结果
   */
  clear(): void {
    this.transcript = ''
  }
}

/**
 * 简化的语音转文字函数
 * 由于Web Speech API的限制，这里提供一个基于时长的占位实现
 * 实际生产环境建议使用第三方API（如阿里云、腾讯云）
 */
export async function simpleTranscribe(
  audioBlob: Blob,
  duration: number
): Promise<string> {
  // 这是一个简化实现
  // 实际应用中应该：
  // 1. 在录音时使用RealtimeSpeechRecognizer实时识别
  // 2. 或者将音频上传到第三方API进行识别
  
  // 返回一个基于时长的占位文字
  return `[语音消息 ${Math.round(duration)}秒]`
}
