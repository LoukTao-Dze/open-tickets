import { Injectable, OnModuleInit } from '@nestjs/common';
import { Client, GatewayIntentBits, Message } from 'discord.js';
import { MessageService } from '../message/message.service';
import type { DiscordMessage } from '../../interface/discord.interface';

export type { DiscordMessage } from '../../interface/discord.interface';

@Injectable()
export class DiscordService implements OnModuleInit {
  client: Client = null as any;

  constructor(
    private messageService: MessageService,
  ) {}

  async onModuleInit() {
    this.client = new Client({
      intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
      ],
    });

    await this.client.login(process.env.DISCORD_TOKEN);

    this.client.on('messageCreate', (msg: Message) => {
      void this.handleMessage(msg);
    });
  }

  private async handleMessage(msg: Message): Promise<void> {
    if (msg.author.bot) return;

    const data: DiscordMessage = {
      id: msg.id,
      channel_id: msg.channelId,
      content: msg.content,
      author: msg.author.username,
      created_at: msg.createdAt,
    };

    await this.messageService.save(data);
  }
}
