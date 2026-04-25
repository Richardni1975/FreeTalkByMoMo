export type UserRole = 'user' | 'admin'
export type MessageType = 'text' | 'voice' | 'system'

export interface Profile {
  id: string
  username: string | null
  nickname: string | null
  avatar_url: string | null
  openid: string | null
  role: UserRole
  created_at: string
  updated_at: string
}

export interface Room {
  id: string
  room_code: string
  name: string
  host_id: string | null
  max_members: number
  member_count: number
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface RoomMember {
  id: string
  room_id: string
  user_id: string
  display_name: string
  is_guest: boolean
  joined_at: string
  last_seen_at: string
}

export interface Message {
  id: string
  room_id: string
  sender_id: string | null
  sender_name: string
  is_anonymous: boolean
  message_type: MessageType
  content: string | null
  voice_url: string | null
  voice_text: string | null
  is_voice_changed: boolean
  is_recalled: boolean
  ip_address: string | null
  created_at: string
}

export interface MuteRecord {
  id: string
  room_id: string
  user_id: string
  muted_by: string | null
  muted_until: string
  reason: string | null
  created_at: string
}

export interface ScreenShare {
  id: string
  room_id: string
  user_id: string
  user_name: string
  is_active: boolean
  started_at: string
  stopped_at: string | null
  created_at: string
}
