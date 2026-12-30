"use client";

import * as React from "react";

export interface LazyImageProps
  extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, "loading" | "decoding"> {
  src: string;
  alt: string;
  priority?: boolean;
}

/**
 * Image wrapper enforcing native lazy loading and asynchronous decoding
 * for every visual asset rendered below the fold.
 */
export function LazyImage({
  src,
  alt,
  priority = false,
  ...rest
}: LazyImageProps) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      decoding={priority ? "sync" : "async"}
      {...rest}
    />
  );
}
