/**
 * 语音变声工具
 * 使用Web Audio API实现简单的音调变换
 */

/**
 * 对音频进行变声处理
 * @param audioBlob 原始音频Blob
 * @param pitchShift 音调偏移（-12到12，负数降调，正数升调）
 * @returns 处理后的音频Blob
 */
export async function applyVoiceChange(
  audioBlob: Blob,
  pitchShift = -3 // 默认降低3个半音，使声音变低沉
): Promise<Blob> {
  try {
    // 创建AudioContext
    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)()
    
    // 将Blob转换为ArrayBuffer
    const arrayBuffer = await audioBlob.arrayBuffer()
    
    // 解码音频数据
    const audioBuffer = await audioContext.decodeAudioData(arrayBuffer)
    
    // 创建离线音频上下文用于处理
    const offlineContext = new OfflineAudioContext(
      audioBuffer.numberOfChannels,
      audioBuffer.length,
      audioBuffer.sampleRate
    )
    
    // 创建音频源
    const source = offlineContext.createBufferSource()
    source.buffer = audioBuffer
    
    // 应用音调变换（通过改变播放速率）
    // 音调变换公式：playbackRate = 2^(pitchShift/12)
    const playbackRate = Math.pow(2, pitchShift / 12)
    source.playbackRate.value = playbackRate
    
    // 连接到输出
    source.connect(offlineContext.destination)
    source.start(0)
    
    // 渲染音频
    const renderedBuffer = await offlineContext.startRendering()
    
    // 将AudioBuffer转换回Blob
    const wavBlob = await audioBufferToWav(renderedBuffer)
    
    return wavBlob
  } catch (error) {
    console.error('语音变声失败:', error)
    // 如果变声失败，返回原始音频
    return audioBlob
  }
}

/**
 * 将AudioBuffer转换为WAV格式的Blob
 */
async function audioBufferToWav(buffer: AudioBuffer): Promise<Blob> {
  const numberOfChannels = buffer.numberOfChannels
  const length = buffer.length * numberOfChannels * 2 + 44
  const arrayBuffer = new ArrayBuffer(length)
  const view = new DataView(arrayBuffer)
  const channels: Float32Array[] = []
  let offset = 0
  let pos = 0

  // 写入WAV文件头
  setUint32(0x46464952) // "RIFF"
  setUint32(length - 8) // file length - 8
  setUint32(0x45564157) // "WAVE"

  setUint32(0x20746d66) // "fmt " chunk
  setUint32(16) // length = 16
  setUint16(1) // PCM (uncompressed)
  setUint16(numberOfChannels)
  setUint32(buffer.sampleRate)
  setUint32(buffer.sampleRate * 2 * numberOfChannels) // avg. bytes/sec
  setUint16(numberOfChannels * 2) // block-align
  setUint16(16) // 16-bit

  setUint32(0x61746164) // "data" - chunk
  setUint32(length - pos - 4) // chunk length

  // 写入音频数据
  for (let i = 0; i < numberOfChannels; i++) {
    channels.push(buffer.getChannelData(i))
  }

  while (pos < length) {
    for (let i = 0; i < numberOfChannels; i++) {
      let sample = Math.max(-1, Math.min(1, channels[i][offset])) // clamp
      sample = sample < 0 ? sample * 0x8000 : sample * 0x7fff // scale to 16-bit signed int
      view.setInt16(pos, sample, true) // write 16-bit sample
      pos += 2
    }
    offset++
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' })

  function setUint16(data: number) {
    view.setUint16(pos, data, true)
    pos += 2
  }

  function setUint32(data: number) {
    view.setUint32(pos, data, true)
    pos += 4
  }
}

/**
 * 检查浏览器是否支持Web Audio API
 */
export function isVoiceChangeSupported(): boolean {
  return !!(window.AudioContext || (window as any).webkitAudioContext)
}
