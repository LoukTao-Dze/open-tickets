export interface User {
  id: string;
  username: string;
  role: string;
  first_name: string | null;
  last_name: string | null;
  display_name: string | null;
  image_url: string | null;
  needsActivation: boolean;
}

export interface UserPayload {
  username: string;
  role: string;
  firstName: string;
  lastName: string;
  displayName: string;
  imageUrl?: string;
}

export interface UserForm {
  username: string;
  role: string;
  firstName: string;
  lastName: string;
  displayName: string;
  imageUrl: string;
}
