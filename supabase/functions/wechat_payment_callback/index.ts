import { createClient } from 'jsr:@supabase/supabase-js@2'
import { Aes } from "npm:wechatpay-axios-plugin@0.9.4"

const supabaseAdmin = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

async function decryptTradeState(MCH_API_V3_KEY: string, associatedData: string, nonce: string, ciphertext: string) {
  const plaintext = await Aes.AesGcm.decrypt(ciphertext, MCH_API_V3_KEY, nonce, associatedData)
  const obj = JSON.parse(plaintext)
  return {
    tradeState: (obj.trade_state ?? "") === "SUCCESS" ? "SUCCESS" : "OTHERS",
    outTradeNo: obj.out_trade_no ?? "",
    transactionId: obj.transaction_id ?? "",
    totalAmount: obj.amount?.total ?? 0
  }
}

Deno.serve(async (req) => {
  try {
    const body = await req.json()
    const { resource } = body

    if (!resource) {
      return new Response(JSON.stringify({ code: 'FAIL', message: '缺少resource' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      })
    }

    const MCH_API_V3_KEY = Deno.env.get('MCH_API_V3_KEY')
    if (!MCH_API_V3_KEY) {
      return new Response(JSON.stringify({ code: 'FAIL', message: '配置错误' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      })
    }

    const { tradeState, outTradeNo, transactionId, totalAmount } = await decryptTradeState(
      MCH_API_V3_KEY,
      resource.associated_data,
      resource.nonce,
      resource.ciphertext
    )

    if (tradeState !== 'SUCCESS') {
      console.log(`[PaymentCallback] Trade state not SUCCESS: ${tradeState}`)
      return new Response(JSON.stringify({ code: 'SUCCESS' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    }

    // 更新订单状态
    const { data: order } = await supabaseAdmin
      .from('orders')
      .select('*')
      .eq('order_no', outTradeNo)
      .maybeSingle()

    if (!order) {
      console.error(`[PaymentCallback] Order not found: ${outTradeNo}`)
      return new Response(JSON.stringify({ code: 'SUCCESS' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    }

    if (order.status === 'paid') {
      console.log(`[PaymentCallback] Order already paid: ${outTradeNo}`)
      return new Response(JSON.stringify({ code: 'SUCCESS' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    }

    // 验证金额
    const expectedAmount = Math.round(order.total_amount * 100)
    if (totalAmount !== expectedAmount) {
      console.error(`[PaymentCallback] Amount mismatch: expected=${expectedAmount}, actual=${totalAmount}`)
      return new Response(JSON.stringify({ code: 'FAIL', message: '金额不匹配' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      })
    }

    // 更新订单
    const { error: updateError } = await supabaseAdmin
      .from('orders')
      .update({
        status: 'paid',
        wechat_transaction_id: transactionId,
        paid_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .eq('order_no', outTradeNo)
      .eq('status', 'pending')

    if (updateError) {
      console.error(`[PaymentCallback] Update error: ${updateError.message}`)
      return new Response(JSON.stringify({ code: 'FAIL', message: updateError.message }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      })
    }

    console.log(`[PaymentCallback SUCCESS] orderNo=${outTradeNo}, transactionId=${transactionId}`)
    return new Response(JSON.stringify({ code: 'SUCCESS' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    })
  } catch (error) {
    console.error(`[PaymentCallback ERROR] error=${error.message}`)
    return new Response(JSON.stringify({ code: 'FAIL', message: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    })
  }
})
