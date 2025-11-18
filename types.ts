export interface ProductState {
  productName: string;
  productDescription: string;
  modelDescription: string;
  modelImage?: File;
  images: File[];
  sceneCount: number;
  adStyle: AdStyle;
  useSearch: boolean;
}

export enum AdStyle {
  AESTHETIC = 'Iklan estetika',
  STORYTELLING = 'Iklan story telling',
  NATURAL_TIKTOK = 'Iklan manual tiktok alami',
  PROFESSIONAL = 'Iklan profesional',
  STORE_SHELF = 'Iklan di toko rak penuh',
  PODCAST_UNBOXING = 'Iklan unboxing podcast casual',
  HANDS_ONLY = 'Iklan unboxing tangan tanpa muka'
}

export interface Scene {
  id: number;
  description: string;
  dialogue: string;
  veoPrompt: string;
  imageUrl?: string;
  videoUrl?: string;
  veoAsset?: any; // Stores the Veo video object for extension
  isGeneratingImage: boolean;
  isGeneratingVideo: boolean;
  isExtending: boolean;
  error?: string;
}

export interface GeneratedContent {
  scenes: Scene[];
}