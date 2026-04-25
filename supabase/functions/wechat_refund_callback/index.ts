import { createClient } from 'jsr:@supabase/supabase-js@2'
import { Aes } from "npm:wechatpay-axios-plugin@0.9.4"

const supabaseAdmin = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

async function decryptRefundState(MCH_API_V3_KEY: string, associatedData: string, nonce: string, ciphertext: string) {
  const plaintext = await Aes.AesGcm.decrypt(ciphertext, MCH_API_V3_KEY, nonce, associatedData)
  const obj = JSON.parse(plaintext)
  return {
    refundStatus: obj.refund_status ?? "",
    outTradeNo: obj.out_trade_no ?? "",
    outRefundNo: obj.out_refund_no ?? "",
    refundAmount: obj.amount?.refund ?? 0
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

    const { refundStatus, outTradeNo, outRefundNo, refundAmount } = await decryptRefundState(
      MCH_API_V3_KEY,
      resource.associated_data,
      resource.nonce,
      resource.ciphertext
    )

    // 获取退款记录
    const { data: refund } = await supabaseAdmin
      .from('refunds')
      .select('*')
      .eq('refund_no', outRefundNo)
      .maybeSingle()

    if (!refund) {
      console.error(`[RefundCallback] Refund not found: ${outRefundNo}`)
      return new Response(JSON.stringify({ code: 'SUCCESS' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    }

    if (refund.status === 'completed') {
      console.log(`[RefundCallback] Refund already completed: ${outRefundNo}`)
      return new Response(JSON.stringify({ code: 'SUCCESS' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    }

    if (refundStatus === 'SUCCESS') {
      // 开始事务：更新退款状态 + 更新商品退款金额 + 更新订单状态
      const { error: updateRefundError } = await supabaseAdmin
        .from('refunds')
        .update({
          status: 'completed',
          completed_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq('refund_no', outRefundNo)
        .eq('status', 'processing')

      if (updateRefundError) {
        console.error(`[RefundCallback] Update refund error: ${updateRefundError.message}`)
        return new Response(JSON.stringify({ code: 'SUCCESS' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      }

      // 更新商品退款金额
      await supabaseAdmin.rpc('update_item_refund_amount', {
        p_order_no: outTradeNo,
        p_item_index: refund.item_index,
        p_refund_amount: refundAmount / 100
      })

      // 更新订单退款总额
      const { data: order } = await supabaseAdmin
        .from('orders')
        .select('refunded_amount')
        .eq('order_no', outTradeNo)
        .maybeSingle()

      if (order) {
        await supabaseAdmin
          .from('orders')
          .update({
            refunded_amount: (order.refunded_amount || 0) + (refundAmount / 100),
            updated_at: new Date().toISOString()
          })
          .eq('order_no', outTradeNo)
      }

      console.log(`[RefundCallback SUCCESS] refundNo=${outRefundNo}`)
    } else if (refundStatus === 'CLOSED') {
      await supabaseAdmin
        .from('refunds')
        .update({
          status: 'closed',
          updated_at: new Date().toISOString()
        })
        .eq('refund_no', outRefundNo)

      console.log(`[RefundCallback CLOSED] refundNo=${outRefundNo}`)
    } else if (refundStatus === 'ABNORMAL') {
      await supabaseAdmin
        .from('refunds')
        .update({
          status: 'abnormal',
          updated_at: new Date().toISOString()
        })
        .eq('refund_no', outRefundNo)

      console.log(`[RefundCallback ABNORMAL] refundNo=${outRefundNo}`)
    }

    return new Response(JSON.stringify({ code: 'SUCCESS' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    })
  } catch (error) {
    console.error(`[RefundCallback ERROR] error=${error.message}`)
    return new Response(JSON.stringify({ code: 'FAIL', message: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    })
  }
})
