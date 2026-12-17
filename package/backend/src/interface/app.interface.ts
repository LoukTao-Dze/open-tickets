export interface UploadedImage {
  buffer: Buffer;
  originalname: string;
}

export interface DiscordMessageResponse {
  type: number;
  content: string;
  mentions: unknown[];
  mention_roles: unknown[];
  attachments: Attachment[];
  embeds: unknown[];
  timestamp: string;
  edited_timestamp: unknown;
  flags: number;
  components: unknown[];
  id: string;
  channel_id: string;
  author: Author;
  pinned: boolean;
  mention_everyone: boolean;
  tts: boolean;
  webhook_id: string;
}

export interface Attachment {
  id: string;
  filename: string;
  size: number;
  url: string;
  proxy_url: string;
  width: number;
  height: number;
  content_type: string;
  content_scan_version: number;
  placeholder: string;
  placeholder_version: number;
}

export interface Author {
  id: string;
  username: string;
  avatar: unknown;
  discriminator: string;
  public_flags: number;
  flags: number;
  bot: boolean;
  global_name: unknown;
  clan: unknown;
  primary_guild: unknown;
}
