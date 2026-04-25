const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders })
  }

  try {
    const { speech, format, rate, len } = await req.json()

    if (!speech || !format || !rate || !len) {
      return new Response(JSON.stringify({ 
        success: false, 
        error: '缺少必要参数' 
      }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    const INTEGRATIONS_API_KEY = Deno.env.get('INTEGRATIONS_API_KEY')
    const API_URL = 'https://app-b5lm19bqw6pt-api-Aa2PZnjEw5NL-gateway.appmiaoda.com/server_api'

    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Gateway-Authorization': `Bearer ${INTEGRATIONS_API_KEY}`
      },
      body: JSON.stringify({
        format,
        rate,
        cuid: crypto.randomUUID(),
        speech,
        len
      })
    })

    const data = await response.json()

    if (data.err_no !== 0) {
      console.error(`[SpeechToText FAILED] error=${data.err_msg}`)
      return new Response(JSON.stringify({ 
        success: false, 
        error: data.err_msg || '语音识别失败' 
      }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    const text = data.result?.[0] || ''
    console.log(`[SpeechToText SUCCESS] text=${text}`)

    return new Response(JSON.stringify({ 
      success: true, 
      text 
    }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })
  } catch (error) {
    console.error(`[SpeechToText ERROR] error=${error.message}`)
    return new Response(JSON.stringify({ 
      success: false, 
      error: error.message 
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })
  }
})
