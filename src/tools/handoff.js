/**
 * Passing a finished file from one tool to the next without downloading it first
 * (merge -> compress -> watermark). Nothing leaves the device.
 */
import { useEffect, useRef } from 'react';

const EVENT = 'tl-send';
let waiting = null; // { to, files }

/** files: [{ blob, name }] */
export function sendTo(toolId, files) {
  waiting = { to: toolId, files: files.map((f) => new File([f.blob], f.name, { type: f.blob.type })) };
  window.dispatchEvent(new CustomEvent(EVENT, { detail: toolId }));
}

/** The Tools page opens the tool that a file was sent to. */
export function useSentTool(open) {
  const latest = useRef(open);
  useEffect(() => {
    latest.current = open;
  });
  useEffect(() => {
    const go = (e) => latest.current(e.detail);
    window.addEventListener(EVENT, go);
    return () => window.removeEventListener(EVENT, go);
  }, []);
}

/** A tool takes the files that were sent to it, whether it is already open or just opening. */
export function useIncoming(toolId, take) {
  const latest = useRef(take);
  useEffect(() => {
    latest.current = take;
  });
  useEffect(() => {
    const look = () => {
      if (!waiting || waiting.to !== toolId) return;
      const { files } = waiting;
      waiting = null;
      latest.current(files);
    };
    look();
    window.addEventListener(EVENT, look);
    return () => window.removeEventListener(EVENT, look);
  }, [toolId]);
}
