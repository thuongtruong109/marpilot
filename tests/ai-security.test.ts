import test from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import {
  aiConfiguration,
  issueAiSession,
  verifyAiSession,
  matchesPassword,
  AI_COOKIE,
} from '../src/lib/server/ai-session';
import {
  boundedJson,
  RequestError,
  sameOrigin,
} from '../src/lib/server/request-json';
import { reserveAiCall, QuotaError } from '../src/lib/server/ai-quota';
import { POST } from '../src/app/api/ai/route';

const secret = 'a'.repeat(48);
const password = 'test-password-long-enough';
const env = { ...process.env };
const restore = () => {
  for (const key of Object.keys(process.env))
    if (!(key in env)) delete process.env[key];
  Object.assign(process.env, env);
};
test('signed sessions reject tampering, wrong keys, malformed payloads and expiry', () => {
  const now = Date.now();
  const token = issueAiSession(secret, now);
  assert.equal(verifyAiSession(token, secret, now), true);
  assert.equal(verifyAiSession(token + 'x', secret, now), false);
  assert.equal(verifyAiSession(token, 'b'.repeat(48), now), false);
  assert.equal(verifyAiSession(token, secret, now + 8 * 3600000), false);
  assert.equal(verifyAiSession('not.a.token', secret, now), false);
});
test('AI fails closed with weak secrets or without durable quota in production', () => {
  assert.equal(
    aiConfiguration({
      NODE_ENV: 'production',
      GEMINI_API_KEY: 'fake',
      AI_ACCESS_PASSWORD: password,
      AI_SESSION_SECRET: secret,
    }).enabled,
    false
  );
  assert.equal(
    aiConfiguration({
      NODE_ENV: 'production',
      GEMINI_API_KEY: 'fake',
      AI_ACCESS_PASSWORD: password,
      AI_SESSION_SECRET: secret,
      UPSTASH_REDIS_REST_URL: 'http://quota.example',
      UPSTASH_REDIS_REST_TOKEN: 'token',
    }).enabled,
    false
  );
  assert.equal(
    aiConfiguration({
      GEMINI_API_KEY: 'fake',
      AI_ACCESS_PASSWORD: password,
      AI_SESSION_SECRET: secret,
    }).enabled,
    false
  );
  assert.equal(
    aiConfiguration({
      NODE_ENV: 'development',
      GEMINI_API_KEY: 'fake',
      AI_ACCESS_PASSWORD: 'short',
      AI_SESSION_SECRET: secret,
    }).enabled,
    false
  );
  assert.equal(
    aiConfiguration({
      NODE_ENV: 'production',
      GEMINI_API_KEY: 'fake',
      AI_ACCESS_PASSWORD: password,
      AI_SESSION_SECRET: secret,
      UPSTASH_REDIS_REST_URL: 'https://quota.example',
      UPSTASH_REDIS_REST_TOKEN: 'token',
    }).enabled,
    true
  );
});
test('password comparison accepts only the expected bounded string', () => {
  assert.equal(matchesPassword(password, password), true);
  assert.equal(matchesPassword('wrong', password), false);
  assert.equal(matchesPassword({ password }, password), false);
});
test('same-origin validation rejects missing and lookalike origins', () => {
  delete process.env.APP_URL;
  try {
    assert.equal(
      sameOrigin(
        new Request('https://app.example/api', {
          headers: { origin: 'https://app.example' },
        })
      ),
      true
    );
    assert.equal(sameOrigin(new Request('https://app.example/api')), false);
    assert.equal(
      sameOrigin(
        new Request('https://app.example/api', {
          headers: { origin: 'https://app.example.attacker' },
        })
      ),
      false
    );
  } finally {
    restore();
  }
});
test('streaming JSON limits count UTF-8 bytes and reject invalid content types', async () => {
  await assert.rejects(
    boundedJson(
      new Request('https://app.example', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ x: 'ế'.repeat(100) }),
      }),
      100
    ),
    (error: RequestError) => error.status === 413
  );
  await assert.rejects(
    boundedJson(
      new Request('https://app.example', { method: 'POST', body: '{}' })
    ),
    (error: RequestError) => error.status === 415
  );
  await assert.rejects(
    boundedJson(
      new Request('https://app.example', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: 'null',
      })
    ),
    (error: RequestError) => error.status === 400
  );
});
test('a stalled JSON upload is cancelled before generating any AI request', async () => {
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('{'));
    },
  });
  const request = new Request('https://app.example', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: stream,
    duplex: 'half',
  } as RequestInit);
  await assert.rejects(
    boundedJson(request, 1000, 10),
    (error: RequestError) => error.status === 408
  );
});
test('server rejects anonymous calls even with a configured provider key', async () => {
  Object.assign(process.env, {
    NODE_ENV: 'development',
    GEMINI_API_KEY: 'fake',
    AI_ACCESS_PASSWORD: password,
    AI_SESSION_SECRET: secret,
  });
  delete process.env.APP_URL;
  delete process.env.UPSTASH_REDIS_REST_URL;
  try {
    const response = await POST(
      new NextRequest('http://localhost/api/ai', {
        method: 'POST',
        headers: {
          origin: 'http://localhost',
          'content-type': 'application/json',
        },
        body: '{"action":"test"}',
      })
    );
    assert.equal(response.status, 401);
  } finally {
    restore();
  }
});
test('quota backend failure stops AI rather than falling back to an unbounded counter', async () => {
  const originalFetch = globalThis.fetch;
  Object.assign(process.env, {
    NODE_ENV: 'production',
    UPSTASH_REDIS_REST_URL: 'https://quota.example',
    UPSTASH_REDIS_REST_TOKEN: 'fake',
  });
  globalThis.fetch = async () => new Response('{}', { status: 503 });
  try {
    await assert.rejects(
      reserveAiCall(),
      (error: QuotaError) => error.status === 503
    );
  } finally {
    globalThis.fetch = originalFetch;
    restore();
  }
});
test('authenticated generation consumes quota, caps output tokens and blocks the next call', async () => {
  const originalFetch = globalThis.fetch;
  const calls: unknown[] = [];
  Object.assign(process.env, {
    NODE_ENV: 'development',
    GEMINI_API_KEY: 'fake',
    AI_ACCESS_PASSWORD: password,
    AI_SESSION_SECRET: secret,
    AI_REQUESTS_PER_MINUTE: '1',
    AI_DAILY_REQUEST_LIMIT: '1',
  });
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.APP_URL;
  globalThis.fetch = async (_request, options) => {
    calls.push(JSON.parse(String(options?.body)));
    return new Response(
      JSON.stringify({
        candidates: [
          { content: { role: 'model', parts: [{ text: 'OK 2026' }] } },
        ],
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  };
  const request = () =>
    new NextRequest('http://localhost/api/ai', {
      method: 'POST',
      headers: {
        origin: 'http://localhost',
        'content-type': 'application/json',
        cookie: `${AI_COOKIE}=${issueAiSession(secret)}`,
      },
      body: '{"action":"test"}',
    });
  try {
    assert.equal((await POST(request())).status, 200);
    assert.equal((await POST(request())).status, 429);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].generationConfig.maxOutputTokens, 32);
  } finally {
    globalThis.fetch = originalFetch;
    restore();
  }
});
