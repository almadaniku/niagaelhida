import React, { useState, useEffect, useRef } from 'react';
import { ProductState, AdStyle, Scene } from './types';
import ProductForm from './components/ProductForm';
import SceneList from './components/SceneList';
import { generateStoryboard, generateSceneImage, generateSceneVideo, extendSceneVideo, checkApiKey, promptApiKeySelection } from './services/geminiService';
import { renderFinalVideo } from './services/renderService';
import { Video, KeyRound, X } from 'lucide-react';

const App: React.FC = () => {
  const [hasKey, setHasKey] = useState(false);
  const [isGeneratingStoryboard, setIsGeneratingStoryboard] = useState(false);
  const [isGeneratingAllVideos, setIsGeneratingAllVideos] = useState(false);
  const [isRendering, setIsRendering] = useState(false);
  const [renderProgress, setRenderProgress] = useState('');
  
  const [showFullPlayer, setShowFullPlayer] = useState(false);
  const [currentPlayerIndex, setCurrentPlayerIndex] = useState(0);
  
  // Ref to auto-play videos in the full player
  const fullPlayerVideoRef = useRef<HTMLVideoElement>(null);

  const [formState, setFormState] = useState<ProductState>({
    productName: '',
    productDescription: '',
    modelDescription: '',
    images: [],
    sceneCount: 3,
    adStyle: AdStyle.NATURAL_TIKTOK,
    useSearch: false,
  });

  const [scenes, setScenes] = useState<Scene[]>([]);

  useEffect(() => {
    // Check for API key availability on mount
    const verifyKey = async () => {
      try {
        const valid = await checkApiKey();
        setHasKey(valid);
      } catch (e) {
        console.error("Key check failed", e);
      }
    };
    verifyKey();
  }, []);

  // Effect for handling Full Player playback sequence
  useEffect(() => {
    if (showFullPlayer && fullPlayerVideoRef.current) {
        const videoEl = fullPlayerVideoRef.current;
        videoEl.load();
        videoEl.play().catch(e => console.warn("Auto-play prevented", e));
        
        const handleEnded = () => {
            if (currentPlayerIndex < scenes.length - 1) {
                // Skip scenes without video
                let nextIndex = currentPlayerIndex + 1;
                while(nextIndex < scenes.length && !scenes[nextIndex].videoUrl) {
                    nextIndex++;
                }
                
                if(nextIndex < scenes.length && scenes[nextIndex].videoUrl) {
                    setCurrentPlayerIndex(nextIndex);
                }
            }
        };

        videoEl.addEventListener('ended', handleEnded);
        return () => videoEl.removeEventListener('ended', handleEnded);
    }
  }, [showFullPlayer, currentPlayerIndex, scenes]);

  const handleKeySelection = async () => {
    await promptApiKeySelection();
    // Re-check after a short delay or assume success if we want to be optimistic
    setTimeout(async () => {
      const valid = await checkApiKey();
      setHasKey(valid);
    }, 1000);
  };

  const handleFormChange = (newState: Partial<ProductState>) => {
    setFormState(prev => ({ ...prev, ...newState }));
  };

  const handleGenerateStoryboard = async () => {
    if (!hasKey) {
      await handleKeySelection();
      return;
    }

    setIsGeneratingStoryboard(true);
    setScenes([]); // Reset scenes

    try {
      const generatedScenes = await generateStoryboard(
        formState.productName,
        formState.productDescription,
        formState.modelDescription,
        formState.adStyle,
        formState.sceneCount,
        formState.images,
        formState.modelImage
      );
      
      // Auto-start image generation for all scenes
      const scenesWithLoading = generatedScenes.map(s => ({
        ...s,
        isGeneratingImage: true
      }));
      setScenes(scenesWithLoading);
      setIsGeneratingStoryboard(false);

      const refImage = formState.images.length > 0 ? formState.images[0] : undefined;
      
      scenesWithLoading.forEach(async (scene) => {
        try {
           const imageUrl = await generateSceneImage(scene.veoPrompt, scene.dialogue, refImage);
           setScenes(prev => prev.map(s => s.id === scene.id ? { ...s, imageUrl, isGeneratingImage: false } : s));
        } catch (error) {
           console.error(`Failed to auto-generate image for scene ${scene.id}`, error);
           setScenes(prev => prev.map(s => s.id === scene.id ? { ...s, isGeneratingImage: false, error: "Auto-image generation failed" } : s));
        }
      });

    } catch (error) {
      alert("Failed to generate storyboard. Please try again.");
      setIsGeneratingStoryboard(false);
    }
  };

  const handleGenerateImage = async (id: number) => {
    setScenes(prev => prev.map(s => s.id === id ? { ...s, isGeneratingImage: true, error: undefined } : s));
    const scene = scenes.find(s => s.id === id);
    if (!scene) return;

    try {
      const refImage = formState.images.length > 0 ? formState.images[0] : undefined;
      const imageUrl = await generateSceneImage(scene.veoPrompt, scene.dialogue, refImage);
      setScenes(prev => prev.map(s => s.id === id ? { ...s, imageUrl, isGeneratingImage: false } : s));
    } catch (error: any) {
      setScenes(prev => prev.map(s => s.id === id ? { ...s, isGeneratingImage: false, error: "Failed to generate image." } : s));
    }
  };

  const handleGenerateVideo = async (id: number) => {
    setScenes(prev => prev.map(s => s.id === id ? { ...s, isGeneratingVideo: true, error: undefined } : s));
    const scene = scenes.find(s => s.id === id);
    if (!scene) return;

    try {
      const refImage = formState.images.length > 0 ? formState.images[0] : undefined;
      const result = await generateSceneVideo(scene.veoPrompt, refImage);
      setScenes(prev => prev.map(s => s.id === id ? { 
          ...s, 
          videoUrl: result.videoUrl, 
          veoAsset: result.asset,
          isGeneratingVideo: false 
      } : s));
    } catch (error: any) {
      let errorMsg = "Failed to generate video.";
      if (error.message?.includes("Requested entity was not found")) {
        errorMsg = "API Key issue. Please re-select your API key.";
        setHasKey(false);
      }
      setScenes(prev => prev.map(s => s.id === id ? { ...s, isGeneratingVideo: false, error: errorMsg } : s));
    }
  };

  const handleExtendVideo = async (id: number) => {
      const scene = scenes.find(s => s.id === id);
      if (!scene || !scene.veoAsset) return;

      setScenes(prev => prev.map(s => s.id === id ? { ...s, isExtending: true, error: undefined } : s));

      try {
          const result = await extendSceneVideo(scene.veoPrompt, scene.veoAsset);
          setScenes(prev => prev.map(s => s.id === id ? {
              ...s,
              videoUrl: result.videoUrl,
              veoAsset: result.asset,
              isExtending: false
          } : s));
      } catch (error: any) {
          setScenes(prev => prev.map(s => s.id === id ? { ...s, isExtending: false, error: "Failed to extend video." } : s));
      }
  };

  const handleGenerateAllVideos = async () => {
      if (!hasKey) {
          await handleKeySelection();
          return;
      }
      setIsGeneratingAllVideos(true);
      
      // Process sequentially to avoid limits
      for (const scene of scenes) {
          if (!scene.videoUrl) {
              await handleGenerateVideo(scene.id);
          }
      }
      setIsGeneratingAllVideos(false);
  };

  const handleRenderFinalVideo = async () => {
      setIsRendering(true);
      setRenderProgress('Initializing...');
      
      try {
          const finalUrl = await renderFinalVideo(scenes, (msg) => setRenderProgress(msg));
          
          // Auto download
          const a = document.createElement('a');
          a.href = finalUrl;
          a.download = `UGC_Ad_${formState.productName.replace(/\s+/g, '_')}.webm`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          
      } catch (e) {
          console.error("Rendering failed", e);
          alert("Failed to render video. Please check if scenes are valid.");
      } finally {
          setIsRendering(false);
          setRenderProgress('');
      }
  };

  const handlePlayFullVideo = () => {
      // Find first scene with video
      const firstIndex = scenes.findIndex(s => s.videoUrl);
      if (firstIndex !== -1) {
          setCurrentPlayerIndex(firstIndex);
          setShowFullPlayer(true);
      }
  };

  return (
    <div className="min-h-screen bg-black text-white p-4 md:p-8 pb-20 relative">
      <div className="max-w-6xl mx-auto space-y-12">
        
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-zinc-800 pb-6">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-gradient-to-br from-pink-500 to-orange-500 rounded-xl flex items-center justify-center shadow-lg shadow-orange-900/20">
               <Video className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-bold tracking-tight">UGC AI Affiliate</h1>
              <p className="text-zinc-400 text-sm">Create viral affiliate videos with Gemini & Veo</p>
            </div>
          </div>
          
          {!hasKey && (
            <button 
              onClick={handleKeySelection}
              className="flex items-center gap-2 bg-zinc-800 hover:bg-zinc-700 px-4 py-2 rounded-lg text-sm font-medium transition"
            >
              <KeyRound className="w-4 h-4 text-yellow-500" />
              Select API Key for Veo
            </button>
          )}
          {hasKey && <div className="text-green-500 text-sm font-medium flex items-center gap-1">● API Key Active</div>}
        </header>

        <main className="grid lg:grid-cols-12 gap-12">
          {/* Left Column: Inputs */}
          <div className="lg:col-span-4">
            <ProductForm 
              state={formState}
              onChange={handleFormChange}
              onSubmit={handleGenerateStoryboard}
              isGenerating={isGeneratingStoryboard}
            />
          </div>

          {/* Right Column: Results */}
          <div className="lg:col-span-8">
             {scenes.length > 0 ? (
               <SceneList 
                 scenes={scenes}
                 onGenerateImage={handleGenerateImage}
                 onGenerateVideo={handleGenerateVideo}
                 onExtendVideo={handleExtendVideo}
                 onGenerateAllVideos={handleGenerateAllVideos}
                 onPlayFullVideo={handlePlayFullVideo}
                 onRenderFinalVideo={handleRenderFinalVideo}
                 isGeneratingAllVideos={isGeneratingAllVideos}
                 isRendering={isRendering}
                 renderProgress={renderProgress}
               />
             ) : (
               <div className="h-full min-h-[400px] flex flex-col items-center justify-center text-zinc-600 border-2 border-dashed border-zinc-800 rounded-3xl bg-zinc-950/50">
                 <Video className="w-16 h-16 mb-4 opacity-20" />
                 <p className="text-lg font-medium">Your storyboard will appear here</p>
                 <p className="text-sm opacity-60">Fill out the form to get started</p>
               </div>
             )}
          </div>
        </main>
      </div>

      {/* Full Video Player Overlay */}
      {showFullPlayer && (
          <div className="fixed inset-0 bg-black/95 z-50 flex flex-col items-center justify-center p-4">
              <button 
                  onClick={() => setShowFullPlayer(false)}
                  className="absolute top-6 right-6 text-zinc-400 hover:text-white"
              >
                  <X className="w-8 h-8" />
              </button>

              <div className="w-full max-w-md aspect-[9/16] bg-black border border-zinc-800 rounded-2xl overflow-hidden relative shadow-2xl">
                  {scenes[currentPlayerIndex]?.videoUrl ? (
                      <video
                          ref={fullPlayerVideoRef}
                          src={scenes[currentPlayerIndex].videoUrl}
                          className="w-full h-full object-contain"
                          controls
                          autoPlay
                      />
                  ) : (
                      <div className="w-full h-full flex items-center justify-center text-zinc-500">
                          Video not available
                      </div>
                  )}
                  
                  <div className="absolute bottom-6 left-6 right-6 bg-black/60 backdrop-blur px-4 py-3 rounded-xl text-center">
                       <p className="text-white text-sm font-medium">"{scenes[currentPlayerIndex]?.dialogue}"</p>
                       <p className="text-zinc-400 text-xs mt-1">Scene {currentPlayerIndex + 1} of {scenes.length}</p>
                  </div>
              </div>
          </div>
      )}

      {/* Instructions/Footer */}
       <div className="max-w-6xl mx-auto mt-12 pt-8 border-t border-zinc-900 text-center text-zinc-500 text-sm">
          <p>Powered by Gemini 2.5 Flash, Imagen 4, and Veo 3.1. Requires a Google AI Studio API Key with access to Veo.</p>
          <a href="https://ai.google.dev/gemini-api/docs/billing" target="_blank" rel="noreferrer" className="text-blue-500 hover:underline">Billing Information</a>
      </div>
    </div>
  );
};

export default App;