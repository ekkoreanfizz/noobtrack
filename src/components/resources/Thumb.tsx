import { useEffect, useState } from 'react';
import { BookOpen, Play } from 'lucide-react';
import { toneOf, type Person } from '@/components/resources/Person';

const images = new Map<string, Promise<string | null>>();
/** Picture of a video, read by the app (kept while it is open); null when it can't be. */
function imageOf(id: string): Promise<string | null> {
  const hit = images.get(id);
  if (hit) return hit;
  const p = fetch('/api/vignette', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) })
    .then((r) => r.json()).then((j: { image?: string }) => (/^data:image\//.test(j.image ?? '') ? j.image! : null)).catch(() => null);
  p.then((v) => { if (!v) images.delete(id); });
  images.set(id, p);
  return p;
}

/** The picture of a video, or its author's colour while it is read; an article keeps the colour. */
export default function Thumb({ videoId, person, small }: { videoId?: string; person: Person; small?: boolean }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setSrc(null);
    if (videoId) imageOf(videoId).then((v) => { if (live) setSrc(v); });
    return () => { live = false; };
  }, [videoId]);
  return (
    <span className={`relative grid aspect-video w-full place-items-center overflow-hidden ${toneOf(person)}`}>
      {!src && <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-br from-black/30 to-white/10" />}
      {src && <img src={src} alt="" className="absolute inset-0 h-full w-full object-cover" />}
      {videoId ? <span aria-hidden="true" className={`relative grid place-items-center rounded-full bg-white/90 text-[rgb(74_50_34)] ${small ? 'h-7 w-7' : 'h-11 w-11 transition group-hover:scale-105'}`}><Play size={small ? 11 : 17} fill="currentColor" className="ml-0.5" /></span>
        : <BookOpen aria-hidden="true" size={small ? 18 : 34} className="relative opacity-90" />}
    </span>
  );
}
