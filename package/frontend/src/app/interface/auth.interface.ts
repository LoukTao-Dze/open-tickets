export interface AuthSession {
  user: {
    user_id: string;
    username: string;
    auth_provider: 'token' | 'bypass' | 'password';
    role: string;
  };
  expires_at: string;
}

export interface AuthProfile {
  user_id: string;
  username: string;
  role: string;
  first_name: string | null;
  last_name: string | null;
  display_name: string | null;
  image_url: string | null;
}

export interface ProfileUpdate {
  firstName: string;
  lastName: string;
  displayName: string;
  imageUrl: string | null;
}
