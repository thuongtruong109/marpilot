import { logStructured } from '@/infrastructure/telemetry/logger';

export interface EmailDeliveryResult {
  delivered: boolean;
  mode: 'resend' | 'webhook' | 'manual_token';
  error?: string;
}

export interface TransactionalEmailInput {
  to: string;
  subject: string;
  text: string;
  html: string;
  category: 'org_invite' | 'password_reset';
  requestId: string;
}

/**
 * Optional zero-dependency transactional email delivery for single-node deployments.
 * - Uses Resend HTTPS API when RESEND_API_KEY + EMAIL_FROM are configured.
 * - Uses a custom HTTPS webhook relay when EMAIL_WEBHOOK_URL (https://) is configured.
 * - Falls back cleanly to 'manual_token' mode when unconfigured (no external service required).
 */
export async function sendTransactionalEmail(
  input: TransactionalEmailInput,
  env = process.env
): Promise<EmailDeliveryResult> {
  const resendKey = env.RESEND_API_KEY?.trim();
  const emailFrom = env.EMAIL_FROM?.trim();

  if (resendKey && emailFrom) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: emailFrom,
          to: [input.to],
          subject: input.subject,
          text: input.text,
          html: input.html,
        }),
        signal: AbortSignal.timeout(8000),
        cache: 'no-store',
      });
      if (!response.ok) {
        const msg = `Resend HTTP ${response.status}`;
        logStructured('warn', 'email_delivery_failed', {
          requestId: input.requestId,
          provider: 'resend',
          category: input.category,
          status: response.status,
        });
        return { delivered: false, mode: 'resend', error: msg };
      }
      logStructured('info', 'email_delivered', {
        requestId: input.requestId,
        provider: 'resend',
        category: input.category,
      });
      return { delivered: true, mode: 'resend' };
    } catch (err) {
      return {
        delivered: false,
        mode: 'resend',
        error: err instanceof Error ? err.message : 'Resend delivery failed',
      };
    }
  }

  const webhookUrl = env.EMAIL_WEBHOOK_URL?.trim();
  if (webhookUrl && webhookUrl.startsWith('https://')) {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      const secret = env.EMAIL_WEBHOOK_SECRET?.trim();
      if (secret) {
        headers.Authorization = `Bearer ${secret}`;
      }
      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          to: input.to,
          subject: input.subject,
          text: input.text,
          html: input.html,
          category: input.category,
        }),
        signal: AbortSignal.timeout(8000),
        cache: 'no-store',
      });
      if (!response.ok) {
        return {
          delivered: false,
          mode: 'webhook',
          error: `Webhook HTTP ${response.status}`,
        };
      }
      return { delivered: true, mode: 'webhook' };
    } catch (err) {
      return {
        delivered: false,
        mode: 'webhook',
        error: err instanceof Error ? err.message : 'Webhook delivery failed',
      };
    }
  }

  return { delivered: false, mode: 'manual_token' };
}
