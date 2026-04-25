import { supabase } from '@/client/supabase'
import type { Room, RoomMember, Message, MuteRecord, ScreenShare } from './types'

// ==================== 聊天室相关 ====================

export async function createRoom(name: string, hostId: string) {
  const roomCode = `ROOM-${Date.now()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`
  
  const { data, error } = await supabase
    .from('rooms')
    .insert({
      room_code: roomCode,
      name,
      host_id: hostId,
      member_count: 0
    })
    .select()
    .maybeSingle()
  
  if (error) throw error
  return data as Room
}

export async function getRoomByCode(roomCode: string) {
  const { data, error } = await supabase
    .from('rooms')
    .select('*')
    .eq('room_code', roomCode)
    .eq('is_active', true)
    .maybeSingle()
  
  if (error) throw error
  return data as Room | null
}

export async function getRoomById(roomId: string) {
  const { data, error } = await supabase
    .from('rooms')
    .select('*')
    .eq('id', roomId)
    .maybeSingle()
  
  if (error) throw error
  return data as Room | null
}

export async function getActiveRooms(limit = 20, offset = 0) {
  const { data, error } = await supabase
    .from('rooms')
    .select('*')
    .eq('is_active', true)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1)
  
  if (error) throw error
  return Array.isArray(data) ? data as Room[] : []
}

export async function updateRoomMemberCount(roomId: string, increment: number) {
  const { error } = await supabase.rpc('increment_room_member_count', {
    room_id: roomId,
    increment_value: increment
  })
  
  if (error) throw error
}

// ==================== 聊天室成员相关 ====================

export async function joinRoom(roomId: string, userId: string, displayName: string, isGuest = false) {
  const { data, error } = await supabase
    .from('room_members')
    .insert({
      room_id: roomId,
      user_id: userId,
      display_name: displayName,
      is_guest: isGuest
    })
    .select()
    .maybeSingle()
  
  if (error) throw error
  return data as RoomMember
}

export async function leaveRoom(roomId: string, userId: string) {
  const { error } = await supabase
    .from('room_members')
    .delete()
    .eq('room_id', roomId)
    .eq('user_id', userId)
  
  if (error) throw error
}

export async function getRoomMembers(roomId: string) {
  const { data, error } = await supabase
    .from('room_members')
    .select('*')
    .eq('room_id', roomId)
    .order('joined_at', { ascending: true })
  
  if (error) throw error
  return Array.isArray(data) ? data as RoomMember[] : []
}

export async function updateLastSeen(roomId: string, userId: string) {
  const { error } = await supabase
    .from('room_members')
    .update({ last_seen_at: new Date().toISOString() })
    .eq('room_id', roomId)
    .eq('user_id', userId)
  
  if (error) throw error
}

// ==================== 消息相关 ====================

export async function sendMessage(params: {
  roomId: string
  senderId: string
  senderName: string
  isAnonymous: boolean
  messageType: 'text' | 'voice' | 'system'
  content?: string
  voiceUrl?: string
  voiceText?: string
  isVoiceChanged?: boolean
  ipAddress?: string
}) {
  const { data, error } = await supabase
    .from('messages')
    .insert({
      room_id: params.roomId,
      sender_id: params.senderId,
      sender_name: params.senderName,
      is_anonymous: params.isAnonymous,
      message_type: params.messageType,
      content: params.content || null,
      voice_url: params.voiceUrl || null,
      voice_text: params.voiceText || null,
      is_voice_changed: params.isVoiceChanged || false,
      ip_address: params.ipAddress || null
    })
    .select()
    .maybeSingle()
  
  if (error) throw error
  return data as Message
}

export async function getMessages(roomId: string, limit = 50, offset = 0) {
  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .eq('room_id', roomId)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1)
  
  if (error) throw error
  const messages = Array.isArray(data) ? data as Message[] : []
  return messages.reverse()
}

export async function recallMessage(messageId: string) {
  const { error } = await supabase
    .from('messages')
    .update({ is_recalled: true })
    .eq('id', messageId)
  
  if (error) throw error
}

export async function deleteVoiceMessage(messageId: string) {
  const { error } = await supabase
    .from('messages')
    .update({ 
      is_recalled: true,
      content: '该语音消息已被删除'
    })
    .eq('id', messageId)
  
  if (error) throw error
}

// ==================== 禁言相关 ====================

export async function muteUser(roomId: string, userId: string, mutedBy: string, reason?: string) {
  const mutedUntil = new Date()
  mutedUntil.setMinutes(mutedUntil.getMinutes() + 30)
  
  const { data, error } = await supabase
    .from('mute_records')
    .insert({
      room_id: roomId,
      user_id: userId,
      muted_by: mutedBy,
      muted_until: mutedUntil.toISOString(),
      reason: reason || null
    })
    .select()
    .maybeSingle()
  
  if (error) throw error
  return data as MuteRecord
}

export async function checkUserMuted(roomId: string, userId: string) {
  const { data, error } = await supabase
    .from('mute_records')
    .select('*')
    .eq('room_id', roomId)
    .eq('user_id', userId)
    .gt('muted_until', new Date().toISOString())
    .order('muted_until', { ascending: false })
    .limit(1)
    .maybeSingle()
  
  if (error) throw error
  return data as MuteRecord | null
}

export async function getMuteRecords(roomId: string) {
  const { data, error } = await supabase
    .from('mute_records')
    .select('*')
    .eq('room_id', roomId)
    .gt('muted_until', new Date().toISOString())
    .order('created_at', { ascending: false })
  
  if (error) throw error
  return Array.isArray(data) ? data as MuteRecord[] : []
}

// ==================== 屏幕共享相关 ====================

export async function startScreenShare(roomId: string, userId: string, userName: string) {
  // 先停止该房间内所有活跃的屏幕共享
  await supabase
    .from('screen_shares')
    .update({ is_active: false, stopped_at: new Date().toISOString() })
    .eq('room_id', roomId)
    .eq('is_active', true)

  // 创建新的屏幕共享记录
  const { data, error } = await supabase
    .from('screen_shares')
    .insert({
      room_id: roomId,
      user_id: userId,
      user_name: userName
    })
    .select()
    .maybeSingle()
  
  if (error) throw error
  return data as ScreenShare
}

export async function stopScreenShare(shareId: string) {
  const { error } = await supabase
    .from('screen_shares')
    .update({ 
      is_active: false, 
      stopped_at: new Date().toISOString() 
    })
    .eq('id', shareId)
  
  if (error) throw error
}

export async function getActiveScreenShare(roomId: string) {
  const { data, error } = await supabase
    .from('screen_shares')
    .select('*')
    .eq('room_id', roomId)
    .eq('is_active', true)
    .maybeSingle()
  
  if (error) throw error
  return data as ScreenShare | null
}

// ==================== 历史记录和搜索 ====================

export async function searchMessages(roomId: string, keyword: string, limit = 50) {
  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .eq('room_id', roomId)
    .or(`content.ilike.%${keyword}%,voice_text.ilike.%${keyword}%`)
    .eq('is_recalled', false)
    .order('created_at', { ascending: false })
    .limit(limit)
  
  if (error) throw error
  return Array.isArray(data) ? data as Message[] : []
}
