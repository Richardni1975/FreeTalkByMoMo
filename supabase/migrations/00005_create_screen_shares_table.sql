-- 创建屏幕共享表
CREATE TABLE screen_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id),
  user_name text NOT NULL,
  is_active boolean DEFAULT true,
  started_at timestamptz DEFAULT now(),
  stopped_at timestamptz,
  created_at timestamptz DEFAULT now()
);

-- 创建索引
CREATE INDEX idx_screen_shares_room_id ON screen_shares(room_id);
CREATE INDEX idx_screen_shares_is_active ON screen_shares(is_active);

-- 设置RLS策略
ALTER TABLE screen_shares ENABLE ROW LEVEL SECURITY;

-- 所有人都可以查看屏幕共享状态
CREATE POLICY "Anyone can view screen shares"
ON screen_shares FOR SELECT
USING (true);

-- 认证用户可以创建屏幕共享记录
CREATE POLICY "Authenticated users can create screen shares"
ON screen_shares FOR INSERT
TO authenticated
WITH CHECK (true);

-- 用户可以更新自己的屏幕共享记录
CREATE POLICY "Users can update their own screen shares"
ON screen_shares FOR UPDATE
TO authenticated
USING (auth.uid() = user_id);