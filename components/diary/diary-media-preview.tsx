"use client";

import { useEffect, useState } from "react";

import { getDiaryMediaObjectUrl } from "@/lib/diary-media-storage";

/** 按 mediaId 从 IndexedDB 取图/视频并展示（带 objectURL 缓存）。 */
export function DiaryMediaPreview({
  mediaId,
  kind,
  className,
}: {
  mediaId: string;
  kind: "image" | "video";
  className?: string;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setUrl(null);
    setMissing(false);
    void getDiaryMediaObjectUrl(mediaId).then((nextUrl) => {
      if (cancelled) return;
      if (nextUrl) setUrl(nextUrl);
      else setMissing(true);
    });
    return () => {
      cancelled = true;
    };
  }, [mediaId]);

  if (missing) {
    return <div className="dn-media-missing">媒体文件已不在本机</div>;
  }
  if (!url) {
    return <div className="dn-media-loading">加载中…</div>;
  }
  if (kind === "video") {
    return <video src={url} controls preload="metadata" playsInline className={className} />;
  }
  return <img src={url} alt="" className={className} />;
}