const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type AskCopilotRequest = {
  prompt?: string;
  job?: {
    vehicleYmm?: string;
    engineModel?: string;
    esnVin?: string;
    faultCode?: string;
  };
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  let payload: AskCopilotRequest = {};
  try {
    payload = (await req.json()) as AskCopilotRequest;
  } catch {
    payload = {};
  }

  const prompt = payload.prompt?.trim() || 'Continue the current diagnostic step.';
  const engine = payload.job?.engineModel || 'the locked engine';
  const fault = payload.job?.faultCode || 'the active fault';

  const body = {
    voice_response: `Logged "${prompt}" against ${engine} / ${fault}. Next, measure Pin 1 to Pin 3 at the differential pressure sensor with key ON, engine OFF.`,
    hud_card: {
      step: 'Test Pin 1-3 voltage (KOEO)',
      spec: 'Target: 4.75V - 5.25V DC',
      next: 'Report voltage reading',
    },
    context: {
      source: 'ask-copilot-starter',
      prompt,
      job: payload.job ?? null,
      note: 'Starter response only. Replace with retrieval over user-scoped manual_chunks.',
    },
  };

  return new Response(JSON.stringify(body), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});
