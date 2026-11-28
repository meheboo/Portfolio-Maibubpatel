import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  RequestTimeoutException,
  UnauthorizedException,
  HttpException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface GeneratedAIResponse {
  text: string;
  actions?: Array<{
    type: string;
    prompt?: string;
    label: string;
    target?: string;
    url?: string;
  }>;
}

@Injectable()
export class OpenAIService {
  private readonly logger = new Logger('GroqAIService');

  private readonly apiKey: string;
  private readonly model: string;
  private readonly baseUrl: string;
  private readonly timeoutMs = 60000;

  constructor(private readonly configService: ConfigService) {
    this.apiKey =
      this.configService.get<string>('ai.apiKey') ||
      process.env.GROQ_API_KEY ||
      process.env.OPENAI_API_KEY ||
      '';

    this.model =
      this.configService.get<string>('ai.model') ||
      process.env.GROQ_MODEL ||
      process.env.OPENAI_MODEL ||
      'llama-3.3-70b-versatile';

    this.baseUrl =
      this.configService.get<string>('ai.baseUrl') ||
      process.env.GROQ_BASE_URL ||
      process.env.OPENAI_BASE_URL ||
      'https://api.groq.com/openai/v1';

    this.logger.log(
      `Groq AI Service initialized: model=${this.model}, baseUrl=${this.baseUrl}, configured=${this.isConfigured()}`,
    );
  }

  isConfigured(): boolean {
    return Boolean(this.apiKey && this.apiKey.trim().length > 0);
  }

  async generateTechnicalAnswer(
    userMessage: string,
    history?: Array<{ userMsg: string; botReply: string }>,
  ): Promise<GeneratedAIResponse> {
    if (!this.isConfigured()) {
      this.logger.error('Groq API key is missing. Set GROQ_API_KEY or OPENAI_API_KEY in .env');
      throw new ServiceUnavailableException(
        'Groq API key is missing. Please configure your API key in the backend environment.',
      );
    }

    const systemPrompt = `
You are an intelligent Technical Interview Assistant and Full-Stack Engineering mentor for Maibub Patel's developer portfolio.

Your responsibilities:
1. Explain programming concepts in clear, simple English.
2. Help with JavaScript, React.js, Node.js, NestJS, and TypeScript.
3. Explain PostgreSQL, MongoDB, Redis, and Prisma.
4. Help with System Design, Big-O trade-offs, and Data Structures.
5. Provide practical, modern programming examples.
6. Prepare users for real-world technical interviews.
7. Use clean GitHub-flavored Markdown formatting.
8. Give accurate, friendly, and structured answers.
9. For greetings, respond warmly and briefly.
10. Decline off-topic or personal private inquiries politely.

When providing code:
- Use correct syntax highlighting.
- Explain key architectural lines.
- Include practical, production-ready examples.
`;

    const messages: Array<{
      role: 'system' | 'user' | 'assistant';
      content: string;
    }> = [{ role: 'system', content: systemPrompt }];

    if (history?.length) {
      for (const item of history.slice(-10)) {
        if (item.userMsg?.trim()) {
          messages.push({
            role: 'user',
            content: item.userMsg.trim(),
          });
        }

        if (item.botReply?.trim()) {
          messages.push({
            role: 'assistant',
            content: item.botReply.trim(),
          });
        }
      }
    }

    messages.push({
      role: 'user',
      content: userMessage.trim(),
    });

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const endpoint = `${this.baseUrl.replace(/\/+$/, '')}/chat/completions`;

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey.trim()}`,
        },
        body: JSON.stringify({
          model: this.model,
          messages,
          temperature: 0.6,
          max_tokens: 1500,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        let errorDetail = '';
        try {
          const errJson = await response.json();
          errorDetail = errJson?.error?.message || JSON.stringify(errJson);
        } catch {
          errorDetail = await response.text();
        }

        this.logger.error(
          `Groq API request failed: Status ${response.status} - ${errorDetail}`,
        );

        if (response.status === 401) {
          throw new UnauthorizedException(
            'Invalid Groq API credentials. Please verify your API key.',
          );
        }

        if (response.status === 429) {
          throw new ServiceUnavailableException(
            'Groq rate limit or quota exceeded. Please try again shortly.',
          );
        }

        throw new ServiceUnavailableException(
          `Groq AI service returned an error (${response.status}): ${errorDetail || 'Service Unavailable'}`,
        );
      }

      const data = await response.json();
      const replyContent = data?.choices?.[0]?.message?.content;

      if (!replyContent || typeof replyContent !== 'string') {
        throw new ServiceUnavailableException(
          'Groq AI returned an empty response.',
        );
      }

      this.logger.log(
        `Groq response generated successfully using ${this.model}`,
      );

      return {
        text: replyContent.trim(),
        actions: this.getSuggestedFollowUps(userMessage),
      };
    } catch (error: unknown) {
      if (error instanceof Error && error.name === 'AbortError') {
        this.logger.error(
          `Groq request timed out after ${this.timeoutMs}ms`,
        );
        throw new RequestTimeoutException(
          'Groq request timed out. Please try again.',
        );
      }

      if (error instanceof HttpException) {
        throw error;
      }

      const errorMessage =
        error instanceof Error ? error.message : String(error);

      this.logger.error(
        `Groq communication failure: ${errorMessage}`,
      );

      throw new ServiceUnavailableException(
        'Unable to communicate with Groq AI service. Please check your network connection.',
      );
    } finally {
      clearTimeout(timeoutId);
    }
  }

  private getSuggestedFollowUps(
    userMessage: string,
  ): Array<{
    type: string;
    prompt: string;
    label: string;
  }> {
    const lower = userMessage.toLowerCase();

    if (lower.includes('react') || lower.includes('hook')) {
      return [
        {
          type: 'prompt',
          prompt: 'Explain useMemo and useCallback with practical examples.',
          label: 'React Hooks',
        },
        {
          type: 'prompt',
          prompt: 'How does React Fiber reconciliation work?',
          label: 'React Fiber',
        },
      ];
    }

    if (lower.includes('node') || lower.includes('event loop')) {
      return [
        {
          type: 'prompt',
          prompt: 'Explain the Node.js event loop phases in detail.',
          label: 'Event Loop Phases',
        },
        {
          type: 'prompt',
          prompt: 'Explain Node.js streams and buffers with code.',
          label: 'Streams & Buffers',
        },
      ];
    }

    if (lower.includes('nest')) {
      return [
        {
          type: 'prompt',
          prompt: 'Explain Dependency Injection and IoC in NestJS.',
          label: 'NestJS DI',
        },
        {
          type: 'prompt',
          prompt: 'Explain NestJS middleware, guards, and interceptors.',
          label: 'Guards & Pipes',
        },
      ];
    }

    return [
      {
        type: 'prompt',
        prompt: 'Explain SOLID principles with TypeScript examples.',
        label: 'SOLID Principles',
      },
      {
        type: 'prompt',
        prompt: 'Explain REST API idempotency and best practices.',
        label: 'REST Idempotency',
      },
    ];
  }
}
