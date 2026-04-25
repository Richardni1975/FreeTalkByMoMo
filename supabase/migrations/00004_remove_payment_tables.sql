-- 删除退款表
DROP TABLE IF EXISTS refunds CASCADE;

-- 删除订单表
DROP TABLE IF EXISTS orders CASCADE;

-- 删除订单状态枚举类型
DROP TYPE IF EXISTS order_status CASCADE;

-- 删除退款状态枚举类型
DROP TYPE IF EXISTS refund_status CASCADE;