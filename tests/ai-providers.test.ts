import test from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { parseAiConnection } from '../src/lib/ai-connection';
import { environmentAiConnection } from '../src/lib/server/ai-environment';
import {
  isPublicAddress,
  publicEndpointAddress,
} from '../src/lib/server/public-endpoint';
import { generateAiContent } from '../src/lib/server/ai-provider';
import { reserveAiCall } from '../src/lib/server/ai-quota';
import { POST } from '../src/app/api/ai/route';

const originalEnv = { ...process.env };
function reset() {
  for (const key of Object.keys(process.env))
    if (!(key in originalEnv)) delete process.env[key];
  Object.assign(process.env, originalEnv);
}
const personal = {
  provider: 'openai' as const,
  model: 'test-model',
  apiKey: 'test-personal-key',
};
function request(connection: unknown) {
  return new NextRequest('http://localhost/api/ai', {
    method: 'POST',
    headers: { origin: 'http://localhost', 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'test', connection }),
  });
}

test('connection parser requires key/model and validates the custom endpoint contract', () => {
  assert.deepEqual(parseAiConnection(personal), personal);
  for (const connection of [
    { ...personal, provider: 'invalid' },
    { ...personal, apiKey: '' },
    { ...personal, apiKey: 'key\nheader' },
    { ...personal, model: '' },
    { ...personal, provider: 'custom', baseUrl: 'http://localhost' },
    {
      ...personal,
      provider: 'custom',
      baseUrl: 'https://user:pass@example.com/v1',
    },
    { ...personal, provider: 'custom', baseUrl: 'https://example.com:8443/v1' },
    {
      ...personal,
      provider: 'custom',
      baseUrl: 'https://example.com/v1?key=leaked',
    },
  ])
    assert.throws(() => parseAiConnection(connection));
  assert.equal(
    parseAiConnection({
      ...personal,
      provider: 'custom',
      baseUrl: 'https://example.com/v1/',
    }).baseUrl,
    'https://example.com/v1'
  );
});
test('server configuration supports generic providers and legacy Gemini without exposing credentials', () => {
  assert.equal(
    environmentAiConnection({
      AI_PROVIDER: 'openai',
      AI_API_KEY: 'generic-key',
      AI_MODEL: 'model',
    })?.provider,
    'openai'
  );
  assert.equal(
    environmentAiConnection({ GEMINI_API_KEY: 'legacy-key' })?.provider,
    'gemini'
  );
  assert.equal(
    environmentAiConnection({ AI_PROVIDER: 'openai', AI_API_KEY: '' }),
    null
  );
});
test('public endpoints block private, metadata, translated, loopback and reserved addresses', async () => {
  for (const ip of [
    '127.0.0.1',
    '10.1.2.3',
    '172.16.1.1',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '224.0.0.1',
    '::1',
    '::ffff:127.0.0.1',
    'fc00::1',
    'fe80::1',
    '64:ff9b::a00:1',
    '2001:db8::1',
  ])
    assert.equal(isPublicAddress(ip), false, ip);
  assert.equal(isPublicAddress('8.8.8.8'), true);
  assert.equal(isPublicAddress('2606:4700:4700::1111'), true);
  await assert.rejects(publicEndpointAddress(new URL('https://127.0.0.1/v1')));
  await assert.rejects(publicEndpointAddress(new URL('https://[::1]/v1')));
});
test('OpenAI and Anthropic adapters forward the selected model and normalize their different responses', async () => {
  const originalFetch = globalThis.fetch;
  const calls: { url: string; headers: Record<string, string>; body: any }[] =
    [];
  globalThis.fetch = async (url, options) => {
    calls.push({
      url: String(url),
      headers: options?.headers as Record<string, string>,
      body: JSON.parse(String(options?.body)),
    });
    return new Response(
      JSON.stringify(
        String(url).includes('anthropic')
          ? { content: [{ type: 'text', text: 'Claude OK' }] }
          : { choices: [{ message: { content: 'OpenAI OK' } }] }
      ),
      { headers: { 'content-type': 'application/json' } }
    );
  };
  try {
    assert.equal(
      (
        await generateAiContent(personal, {
          model: 'ignored',
          contents: 'test',
          config: { maxOutputTokens: 1500 },
        })
      ).text,
      'OpenAI OK'
    );
    assert.equal(
      (
        await generateAiContent(
          { ...personal, provider: 'anthropic' },
          {
            model: 'ignored',
            contents: 'test',
            config: { maxOutputTokens: 1500 },
          }
        )
      ).text,
      'Claude OK'
    );
    assert.equal(calls[0].body.model, personal.model);
    assert.equal(calls[0].headers.Authorization, `Bearer ${personal.apiKey}`);
    assert.equal(calls[0].body.max_completion_tokens, 1500);
    assert.equal(calls[1].body.max_tokens, 1500);
    assert.equal(calls[1].headers['x-api-key'], personal.apiKey);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
test('personal keys work without server secrets and never fall back to the environment key', async () => {
  const originalFetch = globalThis.fetch;
  Object.assign(process.env, {
    NODE_ENV: 'production',
    GEMINI_API_KEY: 'must-not-be-used',
    AI_REQUESTS_PER_MINUTE: '5',
    AI_DAILY_REQUEST_LIMIT: '50',
  });
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.APP_URL;
  let seen = '';
  globalThis.fetch = async (_url, options) => {
    seen = String((options?.headers as Record<string, string>).Authorization);
    return new Response(
      JSON.stringify({ choices: [{ message: { content: 'OK' } }] })
    );
  };
  try {
    const response = await POST(request(personal));
    assert.equal(response.status, 200);
    assert.equal(seen, `Bearer ${personal.apiKey}`);
    assert.equal(
      JSON.stringify(await response.json()).includes(personal.apiKey),
      false
    );
    assert.equal((await POST(request(null))).status, 400);
    assert.equal(
      (await POST(request({ ...personal, apiKey: '' }))).status,
      400
    );
  } finally {
    globalThis.fetch = originalFetch;
    reset();
  }
});
test('connection tests reject empty output and invalid credentials instead of claiming success', async () => {
  const originalFetch = globalThis.fetch;
  Object.assign(process.env, { NODE_ENV: 'production' });
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.APP_URL;
  try {
    globalThis.fetch = async () => new Response('{}');
    assert.equal(
      (await POST(request({ ...personal, apiKey: 'empty-key' }))).status,
      502
    );
    globalThis.fetch = async () =>
      new Response('{"error":"private-details"}', { status: 401 });
    const response = await POST(request({ ...personal, apiKey: 'bad-key' }));
    assert.equal(response.status, 502);
    assert.match((await response.json()).error, /API key/);
  } finally {
    globalThis.fetch = originalFetch;
    reset();
  }
});
test('personal limits are isolated and keep a separate concurrency allowance', async () => {
  Object.assign(process.env, {
    NODE_ENV: 'production',
    AI_REQUESTS_PER_MINUTE: '1',
    AI_DAILY_REQUEST_LIMIT: '1',
  });
  delete process.env.UPSTASH_REDIS_REST_URL;
  try {
    const releaseA = await reserveAiCall(Date.now(), 'test-personal-a', true);
    const releaseB = await reserveAiCall(Date.now(), 'test-personal-b', true);
    await assert.rejects(reserveAiCall(Date.now(), 'test-personal-a', true));
    await releaseA();
    await releaseB();
  } finally {
    reset();
  }
});
