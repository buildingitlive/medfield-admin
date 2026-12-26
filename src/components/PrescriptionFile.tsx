import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

// Prescriptions are private medical files, so there is no permanent link to
// them. Each view asks for a link that stops working after an hour.
const LINK_SECONDS = 60 * 60;
const REUSE_MS = 50 * 60 * 1000;
const cache = new Map<string, { url: string; createdAt: number }>();

async function getSignedUrl(path: string): Promise<string | null> {
  const cached = cache.get(path);
  if (cached && Date.now() - cached.createdAt < REUSE_MS) return cached.url;

  const { data, error } = await supabase.storage
    .from('prescriptions')
    .createSignedUrl(path, LINK_SECONDS);
  if (error || !data) return null;

  cache.set(path, { url: data.signedUrl, createdAt: Date.now() });
  return data.signedUrl;
}

interface PrescriptionFileProps {
  path: string;
  alt: string;
  /** Called with a temporary link for images. PDFs always open in a new tab. */
  onOpenImage?: (url: string) => void;
}

/** Fills its parent with a prescription image, or a PDF tile. Click to open. */
export const PrescriptionFile: React.FC<PrescriptionFileProps> = ({ path, alt, onOpenImage }) => {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const isPdf = path.toLowerCase().endsWith('.pdf');

  useEffect(() => {
    let active = true;
    getSignedUrl(path).then((signedUrl) => {
      if (!active) return;
      setUrl(signedUrl);
      setFailed(!signedUrl);
    });
    return () => {
      active = false;
    };
  }, [path]);

  const open = () => {
    if (!url) return;
    if (!isPdf && onOpenImage) onOpenImage(url);
    else window.open(url, '_blank', 'noopener');
  };

  return (
    <button
      type="button"
      onClick={open}
      disabled={!url}
      aria-label={`Open ${alt}`}
      className="w-full h-full flex items-center justify-center bg-zinc-100 text-[10px] font-bold text-zinc-500"
    >
      {failed ? (
        'Unavailable'
      ) : isPdf ? (
        'PDF'
      ) : url ? (
        <img src={url} alt={alt} className="w-full h-full object-cover" onError={() => setFailed(true)} />
      ) : null}
    </button>
  );
};
