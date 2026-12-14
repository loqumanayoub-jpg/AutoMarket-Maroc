import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
});

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json'
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });

const textValue = (value: unknown) => typeof value === 'string' ? value.trim() : '';

async function sha256(value: string) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  try {
    const body = await request.json();
    const name = textValue(body?.name);
    const phone = textValue(body?.phone);
    const email = textValue(body?.email);
    const subject = textValue(body?.subject);
    const message = textValue(body?.message);

    if (!name || name.length > 120 || !phone || phone.length > 40 ||
        (email && (email.length > 254 || !/^\S+@\S+\.\S+$/.test(email))) ||
        subject.length > 160 || !message || message.length > 5000) {
      return json({ error: 'Invalid message fields' }, 400);
    }

    const forwardedFor = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
    const clientAddress = forwardedFor || request.headers.get('cf-connecting-ip') || 'unknown';
    const rateKey = await sha256(`submit-message:${clientAddress}`);
    const { data: allowed, error: rateError } = await supabaseAdmin.rpc('consume_message_rate_limit', {
      p_rate_key: rateKey,
      p_limit: 5,
      p_window_seconds: 3600
    });

    if (rateError) {
      console.error('Rate limit check failed', rateError);
      return json({ error: 'Message service unavailable' }, 503);
    }
    if (!allowed) return json({ error: 'Too many messages' }, 429);

    const { error: insertError } = await supabaseAdmin.from('messages').insert({
      name,
      phone,
      email: email || null,
      subject: subject || null,
      message,
      status: 'new'
    });

    if (insertError) {
      console.error('Message insert failed', insertError);
      return json({ error: 'Message could not be saved' }, 500);
    }

    return json({ ok: true }, 201);
  } catch (error) {
    console.error('Message submission failed', error);
    return json({ error: 'Invalid request' }, 400);
  }
});