export enum LoadingState {
  IDLE = 'IDLE',
  GENERATING_TEXT = 'GENERATING_TEXT',
  GENERATING_IMAGES = 'GENERATING_IMAGES',
  PUBLISHING = 'PUBLISHING',
  SUCCESS = 'SUCCESS',
  ERROR = 'ERROR'
}

export interface GeneratedPost {
  id: string;
  content: string;
  hashtags: string[];
  imagePrompt: string;
  imageUrl?: string; // Base64 or URL
  imageStatus: 'pending' | 'loading' | 'completed' | 'error';
  selected: boolean;
  scheduledTime?: string; // ISO string
}

export interface FBPage {
  id: string;
  name: string;
  access_token: string;
  category: string;
}

export interface UserSettings {
  geminiApiKey: string;
  fbAppId?: string; // Optional for this demo context
}

export interface FacebookUser {
  id: string;
  name: string;
  pages: FBPage[];
}
