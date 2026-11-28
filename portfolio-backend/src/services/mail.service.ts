
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class MailService implements OnModuleInit {
  private readonly logger = new Logger(MailService.name);
  private readonly brevoApiKey: string;

  constructor(private config: ConfigService) {
    this.brevoApiKey =
      this.config.get<string>('BREVO_API_KEY') || '';
  }

  async onModuleInit() {
    if (this.brevoApiKey) {
      this.logger.log('Brevo HTTPS email service configured successfully.');
    } else {
      this.logger.warn(
        'BREVO_API_KEY is missing. Email sending is disabled.',
      );
    }
  }

  /**
   * Safely escapes user input before rendering HTML emails.
   */
  private escapeHtml(str: string): string {
    if (!str) return '';

    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Converts MAIL_FROM into the sender format required by Brevo.
   * Supports both:
   * Maibub Patel <email@example.com>
   * email@example.com
   */
  private getSender(from: string): {
    name: string;
    email: string;
  } {
    const match = from.match(/^(.*?)\s*<([^<>]+)>$/);

    if (match) {
      return {
        name:
          match[1].replace(/^["']|["']$/g, '').trim() ||
          'Portfolio',
        email: match[2].trim(),
      };
    }

    return {
      name: 'Portfolio',
      email: from.trim(),
    };
  }

  /**
   * Sends an email using the Brevo HTTPS API.
   */
  private async sendEmail(options: {
    from: string;
    to: string;
    subject: string;
    html: string;
  }): Promise<void> {
    if (!this.brevoApiKey) {
      throw new Error('BREVO_API_KEY is not configured.');
    }

    const response = await fetch(
      'https://api.brevo.com/v3/smtp/email',
      {
        method: 'POST',
        headers: {
          accept: 'application/json',
          'api-key': this.brevoApiKey,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          sender: this.getSender(options.from),
          to: [{ email: options.to }],
          subject: options.subject,
          htmlContent: options.html,
        }),
      },
    );

    if (!response.ok) {
      const errorBody = await response.text();

      this.logger.error(
        `Brevo API request failed. Status: ${response.status}. Details: ${errorBody}`,
      );

      throw new Error(
        `Email delivery failed with status ${response.status}.`,
      );
    }
  }

  /**
   * Sends contact notification to owner and auto-reply to visitor.
   */
  async sendContactNotification(data: {
    name: string;
    email: string;
    subject: string;
    message: string;
  }) {
    const ownerEmail = this.config.get<string>('mail.ownerEmail');
    const from = this.config.get<string>('mail.from');

    if (!from || !ownerEmail) {
      throw new Error(
        'Mail configuration missing: MAIL_FROM or OWNER_EMAIL not set',
      );
    }

    const safeName = this.escapeHtml(data.name);
    const safeEmail = this.escapeHtml(data.email);
    const safeSubject = this.escapeHtml(data.subject);
    const safeMessage = this.escapeHtml(data.message).replace(
      /\n/g,
      '<br/>',
    );

    // 1. Send contact notification to portfolio owner.
    await this.sendEmail({
      from,
      to: ownerEmail,
      subject: `[Portfolio Inquiry] ${safeSubject} from ${safeName}`,
      html: `
        <h2>New Portfolio Inquiry</h2>
        <p><strong>Name:</strong> ${safeName}</p>
        <p><strong>Email:</strong> ${safeEmail}</p>
        <p><strong>Subject:</strong> ${safeSubject}</p>
        <p><strong>Message:</strong></p>
        <div style="background-color: #f8fafc; border-left: 4px solid #6366f1; padding: 12px 16px; border-radius: 4px; font-family: sans-serif;">
          ${safeMessage}
        </div>
      `,
    });

    // 2. Send automatic thank-you reply to visitor.
    await this.sendEmail({
      from,
      to: data.email,
      subject: `Thank you for reaching out, ${safeName}!`,
      html: `
        <h2>Hi ${safeName},</h2>
        <p>
          Thank you for getting in touch! I have received your message regarding
          <strong>${safeSubject}</strong> and will get back to you within 24–48 hours.
        </p>
        <br/>
        <p>
          Best regards,<br/>
          <strong>Maibub Patel</strong><br/>
          Full Stack &amp; Backend Engineer
        </p>
      `,
    });

    this.logger.log(
      `Email notification and auto-reply sent successfully for inquiry from ${data.email}`,
    );
  }
}
