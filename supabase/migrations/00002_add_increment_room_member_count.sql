-- 创建RPC函数：增加聊天室成员数
CREATE OR REPLACE FUNCTION increment_room_member_count(room_id uuid, increment_value int)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  UPDATE rooms 
  SET member_count = member_count + increment_value,
      updated_at = now()
  WHERE id = room_id;
END;
$$;