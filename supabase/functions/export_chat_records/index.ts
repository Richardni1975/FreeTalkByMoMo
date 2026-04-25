import { createClient } from 'jsr:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders })
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(JSON.stringify({ error: '未授权' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } }
    )

    const { room_id } = await req.json()

    if (!room_id) {
      return new Response(JSON.stringify({ error: '缺少聊天室ID' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    // 获取聊天室信息
    const { data: room } = await supabase
      .from('rooms')
      .select('name')
      .eq('id', room_id)
      .maybeSingle()

    if (!room) {
      return new Response(JSON.stringify({ error: '聊天室不存在' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    // 获取所有消息
    const { data: messages } = await supabase
      .from('messages')
      .select('*')
      .eq('room_id', room_id)
      .order('created_at', { ascending: true })

    if (!messages || messages.length === 0) {
      return new Response(JSON.stringify({ error: '暂无聊天记录' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    // 生成txt内容
    let txtContent = `聊天室：${room.name}\n`
    txtContent += `导出时间：${new Date().toLocaleString('zh-CN')}\n`
    txtContent += `消息总数：${messages.length}\n`
    txtContent += `${'='.repeat(50)}\n\n`

    for (const msg of messages) {
      const time = new Date(msg.created_at).toLocaleString('zh-CN')
      const sender = msg.sender_name
      const ip = msg.ip_address || '未知'
      
      txtContent += `[${time}] ${sender} (IP: ${ip})\n`
      
      if (msg.is_recalled) {
        txtContent += `  该消息已被撤回\n`
      } else {
        if (msg.message_type === 'text') {
          txtContent += `  ${msg.content}\n`
        } else if (msg.message_type === 'voice') {
          txtContent += `  [语音消息]${msg.is_voice_changed ? '[已变声]' : ''}\n`
          if (msg.voice_text) {
            txtContent += `  转文字：${msg.voice_text}\n`
          }
        } else if (msg.message_type === 'system') {
          txtContent += `  [系统消息] ${msg.content}\n`
        }
      }
      
      txtContent += `\n`
    }

    return new Response(txtContent, {
      status: 200,
      headers: {
        ...corsHeaders,
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': `attachment; filename="chat_${room_id}_${Date.now()}.txt"`
      }
    })
  } catch (error) {
    console.error(`[ExportChatRecords ERROR] error=${error.message}`)
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })
  }
})
