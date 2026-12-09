import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { normalizeLoopSettings, type LoopSettings } from '../lib/loop';
import { deleteLoop, listLoops, loadLoop, saveLoop, type SavedLoopInfo } from '../lib/loopStorage';
import { encodeWav } from '../lib/wav';
import { LoopEngine } from './loopEngine';
import { useMicDevices } from './useMicDevices';

// React glue for the Loopstation. The engine outlives the component: leaving
// the tab stops playback and releases the mic (so the tuner can have it), but
// the loop is still there when you come back.

const SETTINGS_KEY = 'musik-loopstation-settings';

function loadSettings(): LoopSettings {
  try {
    return normalizeLoopSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null'));
  } catch {
    return normalizeLoopSettings(null);
  }
}

function persistSettings(settings: LoopSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // storage full or blocked: the settings just won't survive a reload
  }
}

let shared: LoopEngine | null = null;
function getEngine(): LoopEngine {
  shared ??= new LoopEngine(loadSettings(), persistSettings);
  return shared;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoke on a later tick so the download has a chance to start.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function fileName(name: string): string {
  return name.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'loop';
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : 'Speicher nicht verfügbar';
}

export function useLoopStation() {
  const [engine] = useState(getEngine);
  const view = useSyncExternalStore(engine.subscribe, engine.getView);
  const { devices, refreshDevices } = useMicDevices();
  const [saved, setSaved] = useState<SavedLoopInfo[]>([]);
  const [storageError, setStorageError] = useState<string | null>(null);

  const refreshSaved = useCallback(async () => {
    try {
      setSaved(await listLoops());
    } catch (err) {
      setStorageError(errorText(err));
    }
  }, []);

  // While the Loopstation is open: mic on, audio revived when the page comes
  // back to the foreground. On close: stop and release it all.
  useEffect(() => {
    void engine.startMic().then(refreshDevices);
    const revive = () => {
      if (document.visibilityState === 'visible') engine.resumeAudio();
    };
    document.addEventListener('visibilitychange', revive);
    return () => {
      document.removeEventListener('visibilitychange', revive);
      engine.suspend();
    };
  }, [engine, refreshDevices]);

  useEffect(() => {
    let cancelled = false;
    listLoops().then(
      (loops) => {
        if (!cancelled) setSaved(loops);
      },
      (err: unknown) => {
        if (!cancelled) setStorageError(errorText(err));
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const selectMic = useCallback(
    (deviceId?: string) => engine.startMic(deviceId).then(refreshDevices),
    [engine, refreshDevices],
  );

  const save = useCallback(
    async (name: string) => {
      const loop = engine.snapshot(name);
      if (!loop) return;
      try {
        await saveLoop(loop);
        setStorageError(null);
        engine.markSaved();
        await refreshSaved();
      } catch (err) {
        setStorageError(errorText(err));
      }
    },
    [engine, refreshSaved],
  );

  const load = useCallback(
    async (id: string) => {
      try {
        const loop = await loadLoop(id);
        if (loop) engine.load(loop);
      } catch (err) {
        setStorageError(errorText(err));
      }
    },
    [engine],
  );

  const remove = useCallback(
    async (id: string) => {
      try {
        await deleteLoop(id);
        await refreshSaved();
      } catch (err) {
        setStorageError(errorText(err));
      }
    },
    [refreshSaved],
  );

  const exportMix = useCallback(() => {
    const mix = engine.mixdown();
    if (!mix) return;
    const bpm = Math.round(engine.getView().tempo?.bpm ?? 0);
    downloadBlob(encodeWav(mix.samples, mix.sampleRate), bpm ? `loop-${bpm}bpm.wav` : 'loop.wav');
  }, [engine]);

  const exportLayer = useCallback(
    (id: string) => {
      const layer = engine.layerAudio(id);
      if (!layer) return;
      downloadBlob(encodeWav(layer.samples, layer.sampleRate), `${fileName(layer.name)}.wav`);
    },
    [engine],
  );

  return {
    view,
    engine,
    devices,
    saved,
    storageError,
    selectMic,
    save,
    load,
    remove,
    exportMix,
    exportLayer,
  };
}
