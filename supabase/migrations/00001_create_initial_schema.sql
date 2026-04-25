-- 创建用户角色枚举
CREATE TYPE user_role AS ENUM ('user', 'admin');

-- 创建订单状态枚举
CREATE TYPE order_status AS ENUM ('pending', 'paid', 'completed', 'cancelled', 'refunded');

-- 创建退款状态枚举
CREATE TYPE refund_status AS ENUM ('pending_review', 'processing', 'completed', 'closed', 'abnormal');

-- 创建消息类型枚举
CREATE TYPE message_type AS ENUM ('text', 'voice', 'system');

-- 创建profiles表
CREATE TABLE profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text UNIQUE,
  nickname text,
  avatar_url text,
  openid text,
  role user_role DEFAULT 'user',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- 创建聊天室表
CREATE TABLE rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code text UNIQUE NOT NULL,
  name text NOT NULL,
  host_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
  max_members int DEFAULT 30,
  member_count int DEFAULT 0,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- 创建聊天室成员表
CREATE TABLE room_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid REFERENCES rooms(id) ON DELETE CASCADE,
  user_id uuid REFERENCES profiles(id) ON DELETE CASCADE,
  display_name text NOT NULL,
  is_guest boolean DEFAULT false,
  joined_at timestamptz DEFAULT now(),
  last_seen_at timestamptz DEFAULT now(),
  UNIQUE(room_id, user_id)
);

-- 创建消息表
CREATE TABLE messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid REFERENCES rooms(id) ON DELETE CASCADE,
  sender_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
  sender_name text NOT NULL,
  is_anonymous boolean DEFAULT false,
  message_type message_type DEFAULT 'text',
  content text,
  voice_url text,
  voice_text text,
  is_voice_changed boolean DEFAULT false,
  is_recalled boolean DEFAULT false,
  ip_address text,
  created_at timestamptz DEFAULT now()
);

-- 创建禁言记录表
CREATE TABLE mute_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid REFERENCES rooms(id) ON DELETE CASCADE,
  user_id uuid REFERENCES profiles(id) ON DELETE CASCADE,
  muted_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  muted_until timestamptz NOT NULL,
  reason text,
  created_at timestamptz DEFAULT now()
);

-- 创建订单表
CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_no text UNIQUE NOT NULL,
  user_id uuid NOT NULL REFERENCES profiles(id),
  openid text NOT NULL,
  status order_status DEFAULT 'pending',
  items jsonb NOT NULL DEFAULT '[]',
  total_amount numeric(12,2) NOT NULL,
  refunded_amount numeric(12,2) DEFAULT 0,
  wechat_transaction_id text,
  version int DEFAULT 0,
  paid_at timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- 创建退款表
CREATE TABLE refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  refund_no text UNIQUE,
  order_no text NOT NULL REFERENCES orders(order_no),
  item_index int NOT NULL,
  user_id uuid NOT NULL REFERENCES profiles(id),
  initiated_by text NOT NULL DEFAULT 'user',
  status refund_status DEFAULT 'pending_review',
  refund_quantity int NOT NULL DEFAULT 1,
  refund_amount numeric(12,2) NOT NULL,
  reason text,
  wechat_refund_id text,
  version int DEFAULT 0,
  completed_at timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- 创建索引
CREATE INDEX idx_rooms_room_code ON rooms(room_code);
CREATE INDEX idx_room_members_room_id ON room_members(room_id);
CREATE INDEX idx_room_members_user_id ON room_members(user_id);
CREATE INDEX idx_messages_room_id ON messages(room_id);
CREATE INDEX idx_messages_created_at ON messages(created_at);
CREATE INDEX idx_mute_records_room_user ON mute_records(room_id, user_id);
CREATE INDEX idx_orders_user_id ON orders(user_id);
CREATE INDEX idx_refunds_order_no ON refunds(order_no);

-- 启用Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE messages;
ALTER PUBLICATION supabase_realtime ADD TABLE room_members;
ALTER PUBLICATION supabase_realtime ADD TABLE mute_records;

-- 创建触发器函数：自动同步用户到profiles
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  user_count int;
BEGIN
  SELECT COUNT(*) INTO user_count FROM profiles;
  
  INSERT INTO public.profiles (id, username, openid, role)
  VALUES (
    NEW.id,
    COALESCE((NEW.raw_user_meta_data->>'username')::text, NULL),
    COALESCE((NEW.raw_user_meta_data->>'openid')::text, NULL),
    CASE WHEN user_count = 0 THEN 'admin'::public.user_role ELSE 'user'::public.user_role END
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_confirmed
  AFTER UPDATE ON auth.users
  FOR EACH ROW
  WHEN (OLD.confirmed_at IS NULL AND NEW.confirmed_at IS NOT NULL)
  EXECUTE FUNCTION handle_new_user();

-- 创建辅助函数：检查是否为管理员
CREATE OR REPLACE FUNCTION is_admin(uid uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles p
    WHERE p.id = uid AND p.role = 'admin'::user_role
  );
$$;

-- 创建辅助函数：检查是否为聊天室主持人
CREATE OR REPLACE FUNCTION is_room_host(uid uuid, rid uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM rooms r
    WHERE r.id = rid AND r.host_id = uid
  );
$$;

-- 创建辅助函数：检查用户是否被禁言
CREATE OR REPLACE FUNCTION is_user_muted(uid uuid, rid uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM mute_records m
    WHERE m.room_id = rid AND m.user_id = uid AND m.muted_until > now()
  );
$$;

-- 创建RPC函数：获取可退款金额
CREATE OR REPLACE FUNCTION get_refundable_amount(p_order_no text, p_item_index int)
RETURNS numeric LANGUAGE plpgsql AS $$
DECLARE
  v_item jsonb;
  v_subtotal numeric;
  v_refunded_amount numeric;
BEGIN
  SELECT items->p_item_index INTO v_item FROM orders WHERE order_no = p_order_no;
  
  IF v_item IS NULL THEN
    RETURN 0;
  END IF;
  
  v_subtotal := (v_item->>'subtotal')::numeric;
  v_refunded_amount := COALESCE((v_item->>'refunded_amount')::numeric, 0);
  
  RETURN v_subtotal - v_refunded_amount;
END;
$$;

-- 创建RPC函数：更新商品退款金额
CREATE OR REPLACE FUNCTION update_item_refund_amount(p_order_no text, p_item_index int, p_refund_amount numeric)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_items jsonb;
  v_item jsonb;
  v_refunded_amount numeric;
BEGIN
  SELECT items INTO v_items FROM orders WHERE order_no = p_order_no FOR UPDATE;
  
  v_item := v_items->p_item_index;
  v_refunded_amount := COALESCE((v_item->>'refunded_amount')::numeric, 0) + p_refund_amount;
  
  v_item := jsonb_set(v_item, '{refunded_amount}', to_jsonb(v_refunded_amount));
  v_items := jsonb_set(v_items, ARRAY[p_item_index::text], v_item);
  
  UPDATE orders SET items = v_items WHERE order_no = p_order_no;
END;
$$;

-- Profiles RLS策略
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "管理员可以查看所有用户" ON profiles
  FOR SELECT TO authenticated USING (is_admin(auth.uid()));

CREATE POLICY "用户可以查看自己的资料" ON profiles
  FOR SELECT TO authenticated USING (auth.uid() = id);

CREATE POLICY "用户可以更新自己的资料" ON profiles
  FOR UPDATE TO authenticated USING (auth.uid() = id)
  WITH CHECK (role IS NOT DISTINCT FROM (SELECT role FROM profiles WHERE id = auth.uid()));

-- Rooms RLS策略
ALTER TABLE rooms ENABLE ROW LEVEL SECURITY;

CREATE POLICY "所有人可以查看活跃的聊天室" ON rooms
  FOR SELECT USING (is_active = true);

CREATE POLICY "认证用户可以创建聊天室" ON rooms
  FOR INSERT TO authenticated WITH CHECK (host_id = auth.uid());

CREATE POLICY "主持人可以更新自己的聊天室" ON rooms
  FOR UPDATE TO authenticated USING (host_id = auth.uid());

-- Room Members RLS策略
ALTER TABLE room_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY "所有人可以查看聊天室成员" ON room_members
  FOR SELECT USING (true);

CREATE POLICY "认证用户可以加入聊天室" ON room_members
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

CREATE POLICY "用户可以更新自己的成员信息" ON room_members
  FOR UPDATE TO authenticated USING (user_id = auth.uid());

CREATE POLICY "用户可以退出聊天室" ON room_members
  FOR DELETE TO authenticated USING (user_id = auth.uid());

-- Messages RLS策略
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "所有人可以查看消息" ON messages
  FOR SELECT USING (true);

CREATE POLICY "认证用户可以发送消息" ON messages
  FOR INSERT TO authenticated WITH CHECK (sender_id = auth.uid());

CREATE POLICY "用户可以撤回自己的消息" ON messages
  FOR UPDATE TO authenticated USING (sender_id = auth.uid())
  WITH CHECK (sender_id = auth.uid());

-- Mute Records RLS策略
ALTER TABLE mute_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY "所有人可以查看禁言记录" ON mute_records
  FOR SELECT USING (true);

CREATE POLICY "主持人可以创建禁言记录" ON mute_records
  FOR INSERT TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM rooms WHERE id = room_id AND host_id = auth.uid())
  );

-- Orders RLS策略
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "管理员可以查看所有订单" ON orders
  FOR SELECT TO authenticated USING (is_admin(auth.uid()));

CREATE POLICY "用户可以查看自己的订单" ON orders
  FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE POLICY "用户可以创建订单" ON orders
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

-- Refunds RLS策略
ALTER TABLE refunds ENABLE ROW LEVEL SECURITY;

CREATE POLICY "管理员可以查看所有退款" ON refunds
  FOR SELECT TO authenticated USING (is_admin(auth.uid()));

CREATE POLICY "用户可以查看自己的退款" ON refunds
  FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE POLICY "用户可以申请退款" ON refunds
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());