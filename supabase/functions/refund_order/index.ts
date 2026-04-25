import { createClient } from 'jsr:@supabase/supabase-js@2'
import Wechatpay from "npm:wechatpay-axios-plugin@0.9.4"
import ShortUniqueId from "npm:short-unique-id"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const generateRefundOrderNo = () => `REF-${new Date().toISOString().slice(2,10).replace(/-/g,"")}-${new ShortUniqueId({length:8}).rnd()}`

const supabaseAdmin = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders })
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(JSON.stringify({ success: false, error: '未授权' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } }
    )

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return new Response(JSON.stringify({ success: false, error: '用户未登录' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    const { refund_id } = await req.json()

    if (!refund_id) {
      return new Response(JSON.stringify({ success: false, error: '缺少退款ID' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    // 获取退款记录
    const { data: refund } = await supabaseAdmin
      .from('refunds')
      .select('*')
      .eq('id', refund_id)
      .maybeSingle()

    if (!refund) {
      return new Response(JSON.stringify({ success: false, error: '退款记录不存在' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    if (refund.status !== 'pending_review') {
      return new Response(JSON.stringify({ success: false, error: '退款状态不正确' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    // 获取订单信息
    const { data: order } = await supabaseAdmin
      .from('orders')
      .select('*')
      .eq('order_no', refund.order_no)
      .maybeSingle()

    if (!order || order.status !== 'paid') {
      return new Response(JSON.stringify({ success: false, error: '订单状态不正确' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    // 检查可退款金额
    const { data: refundableData } = await supabaseAdmin.rpc('get_refundable_amount', {
      p_order_no: refund.order_no,
      p_item_index: refund.item_index
    })

    if (!refundableData || refundableData < refund.refund_amount) {
      return new Response(JSON.stringify({ success: false, error: '退款金额超过可退款金额' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    const MERCHANT_ID = Deno.env.get('MERCHANT_ID')
    const MCH_CERT_SERIAL_NO = Deno.env.get('MCH_CERT_SERIAL_NO')
    const MCH_PRIVATE_KEY = Deno.env.get('MCH_PRIVATE_KEY')
    const WECHAT_PAY_PUBLIC_KEY_ID = Deno.env.get('WECHAT_PAY_PUBLIC_KEY_ID')
    const WECHAT_PAY_PUBLIC_KEY = Deno.env.get('WECHAT_PAY_PUBLIC_KEY')

    if (!MERCHANT_ID || !MCH_CERT_SERIAL_NO || !MCH_PRIVATE_KEY || !WECHAT_PAY_PUBLIC_KEY_ID || !WECHAT_PAY_PUBLIC_KEY) {
      return new Response(JSON.stringify({ success: false, error: '微信支付配置不完整' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    const outRefundNo = generateRefundOrderNo()
    const notifyUrl = `${Deno.env.get('SUPABASE_URL')}/functions/v1/wechat_refund_callback`

    // 更新退款记录状态
    await supabaseAdmin
      .from('refunds')
      .update({
        refund_no: outRefundNo,
        status: 'processing',
        updated_at: new Date().toISOString()
      })
      .eq('id', refund_id)

    // 调用微信退款API
    try {
      const wxpay = new Wechatpay({
        mchid: MERCHANT_ID,
        serial: MCH_CERT_SERIAL_NO,
        privateKey: MCH_PRIVATE_KEY,
        certs: { [WECHAT_PAY_PUBLIC_KEY_ID]: WECHAT_PAY_PUBLIC_KEY },
      })

      const { data } = await wxpay.v3.refund.domestic.refunds.post({
        out_trade_no: refund.order_no,
        out_refund_no: outRefundNo,
        reason: refund.reason || "退款",
        notify_url: notifyUrl,
        amount: {
          refund: Math.round(refund.refund_amount * 100),
          total: Math.round(order.total_amount * 100),
          currency: "CNY"
        }
      }, { headers: { "Wechatpay-Serial": WECHAT_PAY_PUBLIC_KEY_ID } })

      if (data.refund_id) {
        await supabaseAdmin
          .from('refunds')
          .update({
            wechat_refund_id: data.refund_id,
            updated_at: new Date().toISOString()
          })
          .eq('id', refund_id)

        return new Response(JSON.stringify({ 
          success: true, 
          refundId: data.refund_id, 
          status: data.status 
        }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        })
      } else {
        await supabaseAdmin
          .from('refunds')
          .update({
            status: 'closed',
            updated_at: new Date().toISOString()
          })
          .eq('id', refund_id)

        return new Response(JSON.stringify({ success: false, error: "发起退款失败" }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        })
      }
    } catch (err) {
      console.error(`[WeChatRefund ERROR] outRefundNo=${outRefundNo}, error=${err?.message || String(err)}`)
      
      await supabaseAdmin
        .from('refunds')
        .update({
          status: 'abnormal',
          updated_at: new Date().toISOString()
        })
        .eq('id', refund_id)

      return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }
  } catch (error) {
    console.error(`[RefundOrder ERROR] error=${error.message}`)
    return new Response(JSON.stringify({ success: false, error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })
  }
})
