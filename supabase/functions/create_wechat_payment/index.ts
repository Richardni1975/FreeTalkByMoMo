import { createClient } from 'jsr:@supabase/supabase-js@2'
import Wechatpay, { Formatter, Rsa } from "npm:wechatpay-axios-plugin@0.9.4"
import ShortUniqueId from "npm:short-unique-id"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const generateOrderNo = () => `ORD-${new Date().toISOString().slice(2,10).replace(/-/g,"")}-${new ShortUniqueId({length:8}).rnd()}`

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

    const { openid, amount, description } = await req.json()

    if (!openid || !amount) {
      return new Response(JSON.stringify({ success: false, error: '缺少必要参数' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    const MERCHANT_ID = Deno.env.get('MERCHANT_ID')
    const MERCHANT_APP_ID = Deno.env.get('MERCHANT_APP_ID')
    const MCH_CERT_SERIAL_NO = Deno.env.get('MCH_CERT_SERIAL_NO')
    const MCH_PRIVATE_KEY = Deno.env.get('MCH_PRIVATE_KEY')
    const WECHAT_PAY_PUBLIC_KEY_ID = Deno.env.get('WECHAT_PAY_PUBLIC_KEY_ID')
    const WECHAT_PAY_PUBLIC_KEY = Deno.env.get('WECHAT_PAY_PUBLIC_KEY')

    if (!MERCHANT_ID || !MERCHANT_APP_ID || !MCH_CERT_SERIAL_NO || !MCH_PRIVATE_KEY || !WECHAT_PAY_PUBLIC_KEY_ID || !WECHAT_PAY_PUBLIC_KEY) {
      return new Response(JSON.stringify({ success: false, error: '微信支付配置不完整，请联系管理员' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    const outTradeNo = generateOrderNo()
    const notifyUrl = `${Deno.env.get('SUPABASE_URL')}/functions/v1/wechat_payment_callback`

    // 创建订单记录
    const { error: orderError } = await supabase
      .from('orders')
      .insert({
        order_no: outTradeNo,
        user_id: user.id,
        openid,
        status: 'pending',
        items: [],
        total_amount: amount
      })

    if (orderError) {
      console.error(`[CreatePayment ERROR] orderError=${orderError.message}`)
      return new Response(JSON.stringify({ success: false, error: '创建订单失败' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    // 调用微信支付API
    try {
      const wxpay = new Wechatpay({
        mchid: MERCHANT_ID,
        serial: MCH_CERT_SERIAL_NO,
        privateKey: MCH_PRIVATE_KEY,
        certs: { [WECHAT_PAY_PUBLIC_KEY_ID]: WECHAT_PAY_PUBLIC_KEY },
      })

      const { data } = await wxpay.v3.pay.transactions.jsapi.post({
        mchid: MERCHANT_ID,
        appid: MERCHANT_APP_ID,
        description: description || '聊天室服务',
        out_trade_no: outTradeNo,
        notify_url: notifyUrl,
        amount: { total: Math.round(amount * 100), currency: 'CNY' },
        payer: { openid },
      }, { headers: { 'Wechatpay-Serial': WECHAT_PAY_PUBLIC_KEY_ID } })

      if (data.prepay_id) {
        const nonceStr = Formatter.nonce()
        const timeStamp = '' + Formatter.timestamp()
        const packageStr = 'prepay_id=' + data.prepay_id
        const paySign = Rsa.sign(
          Formatter.joinedByLineFeed(MERCHANT_APP_ID, timeStamp, nonceStr, packageStr),
          Rsa.from(MCH_PRIVATE_KEY)
        )

        return new Response(JSON.stringify({ 
          success: true, 
          paymentParams: { 
            timeStamp, 
            nonceStr, 
            package: packageStr, 
            signType: 'RSA', 
            paySign 
          },
          orderNo: outTradeNo
        }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        })
      } else {
        return new Response(JSON.stringify({ success: false, error: "发起支付失败" }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        })
      }
    } catch (err) {
      console.error(`[WeChatPay ERROR] outTradeNo=${outTradeNo}, error=${err?.message || String(err)}`)
      return new Response(JSON.stringify({ success: false, error: err?.message || String(err) }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }
  } catch (error) {
    console.error(`[CreatePayment ERROR] error=${error.message}`)
    return new Response(JSON.stringify({ success: false, error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })
  }
})
