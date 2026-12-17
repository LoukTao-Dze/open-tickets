export interface UserRow {
  id: string;
  username: string;
  role: string;
  password_hash: string | null;
}

export interface ProfileFields {
  first_name: string | null;
  last_name: string | null;
  display_name: string | null;
  image_url: string | null;
}

export interface ProfileUserRow extends ProfileFields, UserRow {}
