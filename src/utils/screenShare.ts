/**
 * 屏幕共享工具函数
 * 使用WebRTC技术实现屏幕共享
 */

export interface ScreenShareStream {
  stream: MediaStream
  videoTrack: MediaStreamTrack
}

/**
 * 检查浏览器是否支持屏幕共享
 */
export function isScreenShareSupported(): boolean {
  if (typeof window === 'undefined') return false
  if (!navigator.mediaDevices) return false
  
  return typeof navigator.mediaDevices.getDisplayMedia === 'function'
}

/**
 * 获取屏幕共享流
 * @param includeAudio 是否包含音频（用于播放视频时传输声音）
 */
export async function getScreenShareStream(includeAudio = true): Promise<ScreenShareStream> {
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: true, // 简化配置，移除cursor选项
      audio: includeAudio // 包含音频以支持视频声音
    })

    const videoTrack = stream.getVideoTracks()[0]
    
    if (!videoTrack) {
      throw new Error('无法获取视频轨道')
    }

    return { stream, videoTrack }
  } catch (error) {
    console.error('获取屏幕共享流失败:', error)
    
    // 用户取消选择
    if (error instanceof Error && error.name === 'NotAllowedError') {
      throw new Error('用户取消了屏幕共享')
    }
    
    // 浏览器不支持
    if (error instanceof Error && error.name === 'NotSupportedError') {
      throw new Error('浏览器不支持屏幕共享')
    }
    
    throw new Error('获取屏幕共享流失败')
  }
}

/**
 * 停止屏幕共享流
 */
export function stopScreenShareStream(stream: MediaStream): void {
  stream.getTracks().forEach(track => {
    track.stop()
  })
}

/**
 * 监听屏幕共享停止事件
 * 当用户通过浏览器UI停止共享时触发
 */
export function onScreenShareEnded(
  videoTrack: MediaStreamTrack,
  callback: () => void
): void {
  videoTrack.addEventListener('ended', callback)
}

/**
 * 移除屏幕共享停止事件监听
 */
export function offScreenShareEnded(
  videoTrack: MediaStreamTrack,
  callback: () => void
): void {
  videoTrack.removeEventListener('ended', callback)
}

/**
 * 简化版WebRTC连接管理
 * 注意：这是一个简化实现，实际生产环境需要完整的信令服务器
 */
export class SimpleWebRTCConnection {
  private peerConnection: RTCPeerConnection | null = null
  private stream: MediaStream | null = null

  constructor() {
    // 使用公共STUN服务器
    this.peerConnection = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
      ]
    })
  }

  /**
   * 添加本地流
   */
  addStream(stream: MediaStream): void {
    this.stream = stream
    stream.getTracks().forEach(track => {
      this.peerConnection?.addTrack(track, stream)
    })
  }

  /**
   * 创建offer
   */
  async createOffer(): Promise<RTCSessionDescriptionInit> {
    if (!this.peerConnection) {
      throw new Error('PeerConnection未初始化')
    }

    const offer = await this.peerConnection.createOffer()
    await this.peerConnection.setLocalDescription(offer)
    return offer
  }

  /**
   * 设置远程描述
   */
  async setRemoteDescription(description: RTCSessionDescriptionInit): Promise<void> {
    if (!this.peerConnection) {
      throw new Error('PeerConnection未初始化')
    }

    await this.peerConnection.setRemoteDescription(description)
  }

  /**
   * 创建answer
   */
  async createAnswer(): Promise<RTCSessionDescriptionInit> {
    if (!this.peerConnection) {
      throw new Error('PeerConnection未初始化')
    }

    const answer = await this.peerConnection.createAnswer()
    await this.peerConnection.setLocalDescription(answer)
    return answer
  }

  /**
   * 添加ICE candidate
   */
  async addIceCandidate(candidate: RTCIceCandidateInit): Promise<void> {
    if (!this.peerConnection) {
      throw new Error('PeerConnection未初始化')
    }

    await this.peerConnection.addIceCandidate(candidate)
  }

  /**
   * 监听ICE candidate事件
   */
  onIceCandidate(callback: (candidate: RTCIceCandidate) => void): void {
    if (!this.peerConnection) return

    this.peerConnection.onicecandidate = (event) => {
      if (event.candidate) {
        callback(event.candidate)
      }
    }
  }

  /**
   * 监听远程流
   */
  onTrack(callback: (stream: MediaStream) => void): void {
    if (!this.peerConnection) return

    this.peerConnection.ontrack = (event) => {
      if (event.streams && event.streams[0]) {
        callback(event.streams[0])
      }
    }
  }

  /**
   * 关闭连接
   */
  close(): void {
    if (this.stream) {
      this.stream.getTracks().forEach(track => {
        track.stop()
      })
    }

    if (this.peerConnection) {
      this.peerConnection.close()
      this.peerConnection = null
    }
  }
}
