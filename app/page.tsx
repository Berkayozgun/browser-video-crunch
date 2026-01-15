'use client';

import { useState, useRef, useEffect } from 'react';
import { FFmpeg } from '@ffmpeg/ffmpeg';
import { toBlobURL, fetchFile } from '@ffmpeg/util';

type Resolution = '360p' | '480p' | '720p' | '1080p' | 'Original';
type Preset = 'ultrafast' | 'veryfast' | 'medium' | 'veryslow';

export default function Home() {
  const [loaded, setLoaded] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [videoURL, setVideoURL] = useState<string>('');
  const [logs, setLogs] = useState<string[]>([]);
  const [originalSize, setOriginalSize] = useState<number>(0);
  const [compressedSize, setCompressedSize] = useState<number>(0);
  const [inputResolution, setInputResolution] = useState<{ width: number; height: number } | null>(null);
  const [targetResolution, setTargetResolution] = useState<Resolution>('480p');

  // Performance Stats
  const [processingSpeed, setProcessingSpeed] = useState<string>('0x');
  const [currentFps, setCurrentFps] = useState<number>(0);
  const [elapsedTime, setElapsedTime] = useState<number>(0);

  // Performance Settings
  const [threadsCount, setThreadsCount] = useState<number>(4);
  const [preset, setPreset] = useState<Preset>('medium');

  const ffmpegRef = useRef(new FFmpeg());
  const logContainerRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) {
      setThreadsCount(Math.min(navigator.hardwareConcurrency, 8));
    }
    load();
  }, []);

  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs]);

  const formatSize = (bytes: number) => {
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  };

  const getReduction = () => {
    if (!originalSize || !compressedSize) return null;
    const reduction = ((originalSize - compressedSize) / originalSize) * 100;
    return reduction > 0 ? Math.round(reduction) : 0;
  };

  const load = async () => {
    const baseURL = 'https://unpkg.com/@ffmpeg/core-mt@0.12.6/dist/umd';
    const ffmpeg = ffmpegRef.current;

    ffmpeg.on('log', ({ message }) => {
      setLogs((prev) => [...prev, message]);

      // Parse Performance Stats
      const fpsMatch = message.match(/fps=\s*([\d.]+)/);
      const speedMatch = message.match(/speed=\s*([\d.]+)x/);

      if (fpsMatch) setCurrentFps(parseFloat(fpsMatch[1]));
      if (speedMatch) setProcessingSpeed(`${speedMatch[1]}x`);
    });

    try {
      await ffmpeg.load({
        coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
        wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
        workerURL: await toBlobURL(`${baseURL}/ffmpeg-core.worker.js`, 'text/javascript'),
      });
      setLoaded(true);
    } catch (error) {
      console.error('Error loading FFmpeg:', error);
      setLogs((prev) => [...prev, 'Error loading FFmpeg. Check console.']);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0] || null;
    setFile(selectedFile);
    if (selectedFile) {
      setOriginalSize(selectedFile.size);
      setCompressedSize(0);
      setVideoURL('');

      // Extract Resolution
      const url = URL.createObjectURL(selectedFile);
      const video = document.createElement('video');
      video.src = url;
      video.onloadedmetadata = () => {
        setInputResolution({ width: video.videoWidth, height: video.videoHeight });
        URL.revokeObjectURL(url);
      };
    } else {
      setInputResolution(null);
    }
  };

  const compress = async () => {
    if (!file) return;
    setIsLoading(true);
    setLogs([]);
    setElapsedTime(0);
    setProcessingSpeed('0x');
    setCurrentFps(0);

    const ffmpeg = ffmpegRef.current;
    const startTimestamp = Date.now();

    timerRef.current = setInterval(() => {
      setElapsedTime((Date.now() - startTimestamp) / 1000);
    }, 100);

    try {
      setLogs((prev) => [...prev, 'Writing file...']);
      await ffmpeg.writeFile('input.mp4', await fetchFile(file));

      setLogs((prev) => [...prev, 'Starting compression...']);

      const args = [
        '-threads', threadsCount.toString(),
        '-i', 'input.mp4',
        '-preset', preset,
      ];

      if (targetResolution !== 'Original') {
        const height = parseInt(targetResolution);
        // Use scale=-2:height to maintain aspect ratio and ensure dimensions are even
        args.push('-vf', `scale=-2:${height}`);
      }

      args.push('output.mp4');

      await ffmpeg.exec(args);

      setLogs((prev) => [...prev, 'Compression finished. Reading output...']);
      const data = await ffmpeg.readFile('output.mp4');
      const compressedBlob = new Blob([(data as any).buffer], { type: 'video/mp4' });

      setCompressedSize(compressedBlob.size);
      const url = URL.createObjectURL(compressedBlob);
      setVideoURL(url);
    } catch (error) {
      console.error('Compression error:', error);
      setLogs((prev) => [...prev, 'Error during compression.']);
    } finally {
      setIsLoading(false);
      if (timerRef.current) clearInterval(timerRef.current);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-950 p-4 font-sans text-zinc-100 selection:bg-indigo-500/30">
      <div className="w-full max-w-2xl overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-900/50 shadow-2xl backdrop-blur-xl">
        <div className="bg-gradient-to-r from-indigo-600 to-violet-600 px-8 py-10 text-center relative overflow-hidden">
          <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-10"></div>
          <h1 className="relative text-4xl font-extrabold tracking-tight text-white drop-shadow-md">
            Browser Video Crunch 🎥
          </h1>
          <p className="relative mt-2 text-indigo-100/80">Fast, private, client-side video optimization</p>
        </div>

        <div className="p-8 space-y-8">
          {!loaded ? (
            <div className="flex flex-col items-center justify-center py-12 space-y-4">
              <div className="h-10 w-10 animate-spin rounded-full border-4 border-indigo-500 border-t-transparent"></div>
              <p className="text-lg font-medium text-zinc-400">Loading FFmpeg core...</p>
            </div>
          ) : (
            <div className="space-y-6 animate-in fade-in duration-700">
              {/* File Input */}
              <div className="group relative">
                <div className="flex justify-between items-end mb-2 px-1">
                  <label className="block text-sm font-semibold text-zinc-400">Choose Video File</label>
                  {inputResolution && (
                    <span className="text-xs font-mono text-indigo-400 bg-indigo-500/10 px-2 py-0.5 rounded-md border border-indigo-500/20">
                      Detected: {inputResolution.width}x{inputResolution.height}
                    </span>
                  )}
                </div>
                <div className="relative flex items-center">
                  <input
                    type="file"
                    accept="video/*"
                    onChange={handleFileChange}
                    className="block w-full cursor-pointer rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-3 text-sm text-zinc-300 transition-all file:mr-4 file:rounded-lg file:border-0 file:bg-indigo-600 file:px-4 file:py-1.5 file:text-sm file:font-semibold file:text-white hover:border-zinc-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                  />
                </div>
              </div>

              {/* Resolution Selector */}
              <div className="space-y-3 px-1">
                <label className="block text-sm font-semibold text-zinc-400">Target Output Resolution</label>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {(['360p', '480p', '720p', '1080p', 'Original'] as Resolution[]).map((res) => (
                    <button
                      key={res}
                      onClick={() => setTargetResolution(res)}
                      className={`py-2 px-1 text-xs font-bold rounded-xl border transition-all ${targetResolution === res
                        ? 'bg-indigo-600 border-indigo-500 text-white shadow-lg shadow-indigo-600/20'
                        : 'bg-zinc-950 border-zinc-800 text-zinc-500 hover:border-zinc-600'
                        }`}
                    >
                      {res}
                    </button>
                  ))}
                </div>
              </div>

              {/* Performance Settings */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 px-1">
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <label className="text-sm font-semibold text-zinc-400">Threads</label>
                    <span className="text-xs font-mono text-indigo-400 bg-indigo-500/10 px-2 py-0.5 rounded border border-indigo-500/20">{threadsCount}</span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="8"
                    value={threadsCount}
                    onChange={(e) => setThreadsCount(parseInt(e.target.value))}
                    className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                  />
                </div>
                <div className="space-y-3">
                  <label className="block text-sm font-semibold text-zinc-400">Compression Preset</label>
                  <div className="flex bg-zinc-950 p-1 rounded-xl border border-zinc-800">
                    {(['ultrafast', 'medium', 'veryslow'] as Preset[]).map((p) => (
                      <button
                        key={p}
                        onClick={() => setPreset(p)}
                        className={`flex-1 py-1.5 text-[10px] font-bold rounded-lg transition-all ${preset === p
                            ? 'bg-zinc-800 text-white shadow-inner'
                            : 'text-zinc-500 hover:text-zinc-400'
                          }`}
                      >
                        {p.charAt(0).toUpperCase() + p.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Action Button */}
              <button
                onClick={compress}
                disabled={!file || isLoading}
                className={`w-full rounded-2xl py-4 text-lg font-bold transition-all transform active:scale-[0.98] ${!file || isLoading
                  ? 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                  : 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20 hover:bg-indigo-500 hover:shadow-indigo-600/40'
                  }`}
              >
                {isLoading ? (
                  <span className="flex items-center justify-center gap-2">
                    <svg className="h-5 w-5 animate-spin" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    Processing...
                  </span>
                ) : (
                  'Compress Video'
                )}
              </button>

              {/* Performance Metrics */}
              {(isLoading || elapsedTime > 0) && (
                <div className="grid grid-cols-3 gap-3 animate-in fade-in slide-in-from-bottom-4 duration-700">
                  <div className="p-4 rounded-2xl bg-zinc-950 border border-zinc-800 flex flex-col items-center justify-center text-center">
                    <p className="text-[9px] font-black text-zinc-500 uppercase tracking-widest mb-1">Elapsed</p>
                    <p className="text-xl font-bold font-mono text-zinc-100">{elapsedTime.toFixed(1)}<span className="text-xs ml-0.5">s</span></p>
                  </div>
                  <div className="p-4 rounded-2xl bg-zinc-950 border border-zinc-800 flex flex-col items-center justify-center text-center">
                    <p className="text-[9px] font-black text-zinc-500 uppercase tracking-widest mb-1">Speed</p>
                    <p className={`text-xl font-bold font-mono ${parseFloat(processingSpeed) >= 1 ? 'text-emerald-400' : 'text-amber-400'}`}>
                      {processingSpeed}
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-zinc-950 border border-zinc-800 flex flex-col items-center justify-center text-center">
                    <p className="text-[9px] font-black text-zinc-500 uppercase tracking-widest mb-1">FPS</p>
                    <p className="text-xl font-bold font-mono text-indigo-400">{currentFps}</p>
                  </div>
                </div>
              )}

              {/* Logs */}
              <div className="space-y-4">
                <div className="flex justify-between items-center px-1">
                  <h3 className="text-sm font-semibold text-zinc-400">Processing Logs</h3>
                  {isLoading && (
                    <span className="text-[10px] font-bold text-indigo-400 animate-pulse uppercase tracking-widest">Running FFmpeg</span>
                  )}
                </div>
                <div
                  ref={logContainerRef}
                  className="h-24 overflow-y-auto rounded-xl bg-black p-4 font-mono text-[10px] leading-relaxed text-indigo-400/90 border border-zinc-800/50"
                >
                  {logs.length === 0 ? (
                    <span className="text-zinc-600 italic">Ready to process...</span>
                  ) : (
                    logs.map((log, i) => <div key={i} className="mb-0.5">{log}</div>)
                  )}
                </div>
              </div>

              {/* Job Summary Card */}
              {videoURL && (
                <div className="space-y-6 pt-4 border-t border-zinc-800 animate-in fade-in zoom-in-95 duration-500">
                  <div className="space-y-4">
                    <h3 className="text-sm font-semibold text-zinc-400 px-1">Job Summary</h3>
                    <div className="grid grid-cols-2 gap-4">
                      {/* Input Info */}
                      <div className="p-4 rounded-2xl bg-zinc-950 border border-zinc-800">
                        <p className="text-[10px] font-bold text-zinc-500 uppercase mb-2">Original</p>
                        <div className="space-y-1">
                          <p className="text-lg font-bold text-zinc-200">{formatSize(originalSize)}</p>
                          <p className="text-xs text-zinc-500">{inputResolution?.width}x{inputResolution?.height}</p>
                        </div>
                      </div>
                      {/* Output Info */}
                      <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20">
                        <p className="text-[10px] font-bold text-emerald-500/70 uppercase mb-2">Compressed</p>
                        <div className="space-y-1">
                          <p className="text-lg font-bold text-emerald-400">{formatSize(compressedSize)}</p>
                          <p className="text-xs text-zinc-500/50">
                            {targetResolution === 'Original' ? 'Same Res' : `Target: ${targetResolution}`}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-center p-3 rounded-xl bg-emerald-500 text-black font-extrabold text-sm shadow-xl shadow-emerald-500/20">
                      🚀 Saved {getReduction()}% of storage space!
                    </div>
                  </div>

                  <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-black shadow-2xl">
                    <video
                      controls
                      src={videoURL}
                      className="w-full"
                    />
                  </div>

                  <div className="mt-4">
                    <a
                      href={videoURL}
                      download="compressed_video.mp4"
                      className="flex items-center justify-center gap-3 w-full rounded-2xl bg-white px-6 py-4 text-lg font-bold text-black transition-all hover:scale-[1.02] active:scale-[0.98] shadow-2xl group"
                    >
                      <span>Download Video</span>
                      <span className="transition-transform group-hover:translate-y-1">⬇️</span>
                    </a>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
